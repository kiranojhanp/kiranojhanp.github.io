---
title: "Signals vs React Compiler"
date: 2026-12-16
draft: false
summary: "React Compiler made the old speed comparison between React and signals fair. What remains is a different model of what re-renders, what subscribes, and how much you have to trust. An opinionated comparison."
---

I didn't build another state library because React is slow. In 2026, that argument doesn't hold up.

React Compiler reads your components at build time and inserts memoization wherever it can prove a skip is safe. The `useMemo` and `useCallback` calls teams used to scatter through their code are mostly unnecessary now, along with many of the dependency-array bugs that came with them. The old gap hasn't vanished entirely. On a synthetic counter, Solid is roughly 3x faster than React with Compiler; on a realistic 200-component dashboard, it is about 1.4x faster. Once network and database latency enter the picture, the gap gets hard to notice. Raw render speed is rarely what users feel. INP is.

So when I compare signals and React Compiler, speed is not my main axis. The real differences are what re-renders, how visible the dependency graph is, and how fine-grained a subscription can get. Those differences come with costs on both sides. The cost of choosing the wrong model rarely shows up in a benchmark; it shows up in how hard the next feature is to reason about.

## What React Compiler fixes

The classic React loop hasn't changed. State lives in a component. When it changes, React re-renders that component and its descendants, then diffs the result. The old fix was manual: wrap children in `memo`, fill in dependency arrays, and hope nobody passed a fresh object literal.

Compiler takes over the manual part. Toggle it in the demo:

<react-cascade-demo></react-cascade-demo>

With Compiler off, raw React re-renders `Counter`, `BigCountNumber`, and `Decoration` when `count` changes. `Decoration` takes no props, but it still gets pulled along. With Compiler on, the fair 2026 baseline, `Decoration` is skipped automatically. Nobody added `memo`; the compiler proved the skip was safe.

That is why comparing signals to raw React in 2026 is a straw man. The cascade that used to punish you for forgetting `memo` is handled by the build step. If you have an existing React app, enabling Compiler is the obvious first move. For most teams, that is a free win.

It just doesn't solve everything.

## The graph is still implicit

Signals make dependencies explicit. Read a signal inside a computation or effect and you are subscribed to it. Write to it, and only the computations and effects that read it run again. You can read the code and say what will update.

<signal-graph-demo></signal-graph-demo>

Change `count` and only `count → doubled → effect` flashes. `fullName` stays quiet because it never read `count`. The component is not the unit of work here; the read is.

React with Compiler asks you to trust that the compiler saw the right dependencies and made the right choice. Usually it does. When it bails out, or when code bends the Rules of React, the result is harder to see, and the debugging tools are still maturing. That is a reasonable trade for a team fluent in React. It is a harder model to teach, especially when a dashboard or live-data view updates the wrong subtree.

Signals carry their own cost here. The graph is explicit only if you understand where reads happen; conditional reads create conditional subscriptions. Large graphs and effects can still surprise you. The difference is that the dependency is something you wrote, not something a compiler inferred from your component tree.

## Subscription granularity is a separate problem

Compiler memoizes computations, like `const total = items.reduce(...)`. It does not make a subscription narrower.

Imagine a store with ten fields and a header that reads `user.name`. Change `items`, and every `getState()` subscriber still wakes up; selectors then decide whether its component should render. Memoization may make the resulting render cheap, but the component still wakes.

<field-subscription-demo></field-subscription-demo>

This is the wall I kept hitting. `CountDisplay` reads `store.count` only. `NameDisplay` reads `store.name` only. If both subscribe to the whole store, either write re-renders both. Compiler cannot fix that, because the problem isn't a missing computation cache. The subscription itself is too coarse.

In Signalry, store fields are signals, so `useSignalValue(store.count)` subscribes to one field:

```tsx
function Count() {
  const count = useSignalValue(store.count); // only re-renders when count changes
  return <span>{count}</span>;
}
```

There is no `(s) => s.count` selector to write, and changing `name` doesn't wake `Count`. Selector-based stores can approximate this, but then field-level subscriptions become an optimization you have to maintain, and they are easy to weaken by accident. Signals make it the default. For a large store with frequent writes, that is the difference between a fast app and a chatty one. Compiler helps at one layer; subscription granularity is another axis entirely.

## Pros and cons

|  | React Compiler | Signals |
|---|---|---|
| **What updates** | Components whose inputs changed, minus safe subtrees the compiler skips | Computations and effects that read the changed signal |
| **Dependency graph** | Inferred at build time; implicit in the source | Built from reads at runtime; explicit in the source |
| **Subscriptions** | Component and store level unless you add selectors | Field or read level by default |
| **Pros** | Keeps existing React code and ecosystem; removes most manual memoization | Fine-grained updates by default; visible dependencies; derived state is natural |
| **Cons** | Implicit graph; doesn't fix coarse subscriptions; depends on the Rules of React; compiler debugging is less transparent | Needs a signal runtime; in React, an adapter or build transform; smaller ecosystem outside React |
| **Best fit** | Most React apps; teams optimizing for delivery speed | Frequent updates, live dashboards, editors; greenfield projects outside React |

The short version: React Compiler makes React's component model cheaper. Signals change the model. If your problem is expensive re-renders in an otherwise healthy React app, Compiler is probably the right tool. If your problem is that the wrong things wake up, or you want state dependencies visible in the code, signals answer a different question.

## Why Signalry exists

I tried the alternatives first.

Zustand is small and honest, but broad by default, with no built-in computed values and side effects living outside. You end up adding memoization to recover what signals give you for free.

Jotai models everything as atoms. It's a good fit for many small pieces of state; for grouped state like a form or persisted settings, you end up wiring many atoms together.

Preact Signals gets the `.value` API right. In React, it needs a Babel transform or a `useSignals()` call at the top of every component that reads a signal, so React knows the component might have read one during render. It works, but it feels bolted on.

I wanted something plainer: a signal I can read anywhere, a store where every field is already a signal, and React hooks that subscribe to one field with no build step.

That is what Signalry is. The core has no React in it:

```ts
const count = signal(0);
const doubled = computed(() => count.value * 2);
effect(() => console.log(count.value, doubled.value));
```

Stores fell out of the same design. If every field is a signal, selectors, persistence, hydration, SSR, and devtools can build on one mechanism. `getState()` returns the same snapshot reference until a field actually changes, and copies only the keys that changed. Persistence is a separate entry point, `import { persist } from "@kiranojhanp/signalry/persist"`, that listens to the same graph, so the core doesn't pay for it.

Async was the other place I got tired of boilerplate: an ID changes mid-fetch, two requests race, the wrong one wins. `asyncComputed` cancels the previous run through `AbortSignal`:

```ts
const userId = signal(1);
const user = asyncComputed(async (abort) => {
  const id = userId.value; // tracked before the first await
  const res = await fetch(`/api/users/${id}`, { signal: abort });
  return res.json();
});
```

If React Compiler already solves your problem, you don't need Signalry. React with Compiler is the right default for most apps. Add a signal layer only where the model buys you something.

## The distribution argument

I think signals won the architectural argument. React won the distribution argument.

Choosing Solid or Svelte 5 means re-evaluating routing, data fetching, charts, animation, your design system, error monitoring, and, increasingly in 2026, the LLM coding assistant your team uses. Most LLMs generate React idioms by default because React has far more training data.

My decision rules are simple:

- **Existing React app:** enable Compiler first. You get the easy wins without migrating anything.
- **Greenfield, performance-critical, small team, ecosystem breadth less important:** Solid or Svelte 5 is the right call.
- **Greenfield where velocity, hiring, and ecosystem matter most:** React with Compiler. The advantages compound.
- **React app with hot paths:** keep React and Compiler, and use signal semantics where updates are frequent enough to matter, such as dashboards, live data, and editors. That is what Signalry is for.

If you only need a tiny store, Zustand is still about 0.27 kB gzipped versus about 4.27 kB for Signalry's core. If you live in Preact, Preact Signals core is about 1.66 kB with zero friction. If you like many small atoms, Jotai was built for that.

## What it comes down to

React Compiler closed the gap that made raw React a bad comparison. That is good for React, and for anyone who remembers debugging a missing `useMemo`. What it didn't change is the difference in model: Compiler makes React's component-level re-renders cheaper, while signals change what gets tracked in the first place.

If your bottleneck is React's component model, stay with React and Compiler. If you keep asking why something updated or why it subscribed, signals offer a clearer answer: read registers, write invalidates, computed keeps its version, effect runs. You stop guessing what re-rendered and start knowing.

I built Signalry for that middle ground. To try it on one hot path:

```bash
npm install @kiranojhanp/signalry
```

The quick start and benchmarks are in the [readme](https://github.com/kiranojhanp/signalry#readme), and the internals are in [reactivity.md](https://github.com/kiranojhanp/signalry/blob/main/docs/reactivity.md).
