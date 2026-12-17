---
title: "Why I built Signalry"
date: 2026-03-12
draft: false
summary: "React Compiler made React's re-renders cheaper. Signals change what gets tracked in the first place. I built Signalry to get that model without leaving React. Here is how both work, how Signalry compares with Preact Signals and Zustand, and when to choose something else."
---

By the early 2010s, web interfaces had outgrown the way most teams built them. State lived in JavaScript variables, the DOM held its own copy, and every event handler had to update both. jQuery made DOM changes easy. Keeping a growing app consistent was still hard: one missed update left the screen showing something that was no longer true, and finding the handler that forgot to update an element took time.

Facebook hit the same problem on the News Feed, one of the most dynamic surfaces on the site. In 2011, Jordan Walke, an engineer there, built an internal prototype called FaxJS, borrowing ideas from XHP, a PHP library Facebook used to build interfaces. It worked well enough to use in the News Feed. React was [released publicly at JSConf US in May 2013](https://youtu.be/GW0rj4sNH2w).

React's pitch was declarative. Instead of writing the steps that change the DOM, you describe what the interface should look like for the current state, and React works out the rest. It also brought components, one-way data flow from parent to child, and the virtual DOM. The internals changed a lot over the next decade: Fiber in 2017 made rendering interruptible so React could prioritize work, hooks in 2019 let function components hold state, and concurrent rendering in 2022 made that scheduling part of the public model. One idea stayed constant. The component, and re-rendering it, remained the center of the system.

That choice is the thread running through what follows. I'll start with how React updates a screen and what that costs, then turn to the signal model most other frameworks chose and what React Compiler does and doesn't fix. The second half turns to Signalry: why I built it, how its graph, store, and React hooks work, and when you should pick something else. You don't need to know anything about reactivity to follow along.

## How React updates the screen

Reactivity is the general idea that when state changes, everything that depends on it updates without you manually pushing the new value around. A spreadsheet is the clearest example: change one cell and the cells with formulas pointing at it recalculate. React is one answer to that problem, and its answer is built around components.

State lives in a component:

```tsx
function Counter() {
  const [count, setCount] = useState(0);
  return (
    <div>
      <button onClick={() => setCount(count + 1)}>
        Increment ({count})
      </button>
      <CountDisplay count={count} />
      <StaticNote />
    </div>
  );
}
```

Clicking the button calls `setCount`. React schedules an update and calls `Counter` again. The function returns a new tree of elements, a plain JavaScript description of the UI rather than real DOM nodes. React compares the new tree with the one from the previous render, works out the differences, and applies the smallest set of DOM operations it can. That comparison is what people mean by the virtual DOM. A re-render here means the function ran and the diff happened; it doesn't mean the browser DOM was rewritten.

What React doesn't know is the important part. `StaticNote` takes no props. Its output cannot depend on `count`. But `Counter` returned `<StaticNote />` again, and without more information React has to assume `StaticNote` might have changed, so it calls `StaticNote` too and compares its output. The unit of work is the component. When its state changes, React re-renders that component and, unless something stops it, everything beneath it.

That difference is easy to see in React DevTools: turn on "Highlight updates when components render" to watch function runs, then use Chrome's Paint flashing to see how little of the real page moves. Felix Gerschau's [guide to React re-renders](https://felixgerschau.com/react-rerender-components/) walks through the same check.

The manual way to stop a cascade is to wrap the child in `memo`, which compares props and skips the render when they haven't changed. For calculations and callbacks, `useMemo` and `useCallback` cache a value or a function identity until their dependencies change. Where state lives matters too: moving a changing value into a smaller component closer to where it is used can often save more work than `memo` ever will. That's where the costs of the model start.

## What the component model costs

The model is predictable: data flows one way, state lives close to the view that uses it, and a component's output is a function of its props and state. That's why React won. The cost shows up in four places.

- **Re-render cascades.** A state change at the top of a tree re-renders the whole subtree below it unless something stops it. `StaticNote` in the example above does no work relevant to `count`, but it gets called and diffed anyway.
- **Dependencies you write twice.** Caching work means naming its inputs. `const total = items.reduce(...)` never says what it reads; the `useMemo` array next to it does. Miss one entry and the closure keeps a stale value. Pass a fresh object or arrow function and memo sees new props on every render. Over time, `memo`, `useMemo`, `useCallback`, and dependency arrays become a second version of your code. It has to stay in sync with the first, and it's hard to tell which entries are load-bearing and which are habit.
- **Subscriptions stay coarse.** Much of the state in a real React app lives in an external store read through `useSyncExternalStore`, or in context. Both subscribe at a coarser level than the value a component cares about. A store subscription wakes on any store write, and a selector decides afterward whether the component's slice changed. Every consumer of a context value re-renders when that value changes. The fine-grained decision happens after the wake-up.
- **The component is still the unit.** If one number in a large component changes, the whole function runs again and its output gets diffed. You can narrow that by splitting components and pushing state down, but that is architecture you have to maintain, and a single state read near the top of a tree can undo it.

None of this means React is a bad design. It is a design with a cost that grows with the size of the tree that has to be checked. The next model starts by changing the unit of work itself.

## How signals work

The other model starts from a different unit. Instead of components subscribing to state, individual values subscribe to other values.

```ts
const count = signal(0);
const doubled = computed(() => count.value * 2);

effect(() => {
  console.log(count.value, doubled.value);
});
```

A `signal` holds a value you read and write through `.value`. A `computed` is a read-only value derived from other signals. An `effect` is a function that runs for its side effects, like writing to the DOM or logging. The first time the effect runs, it reads `count.value` and `doubled.value`. Those reads are recorded: the effect now depends on `doubled`, and `doubled` depends on `count`. The nodes and the links between them form the dependency graph.

Writing `count.value = 1` affects only the nodes that read `count`. `doubled` is marked stale; it recalculates the next time someone reads it. The effect that read `doubled` runs again. A `fullName` computation that only read `firstName` and `lastName` is never marked, never checked, and never runs. There is no component to re-render and no tree to diff. In a renderer built on signals, a DOM text node can be bound straight to `count`, so one write updates one node and stops.

<signal-graph-demo></signal-graph-demo>

Change `count` and only `count → doubled → log` updates. `fullName` stays quiet because it never read `count`. The component is not the unit of work here; the read is.

Because dependencies are recorded from reads that actually happened, they can be conditional. `if (showDetails.value) console.log(details.value)` subscribes the effect to `details` only when `showDetails` is true. That precision is the point, and it is also where surprises live: the graph follows what ran, not what you might have meant. Effects need cleanup and ownership rules so old subscriptions don't leak, and debugging shifts from "why did this component render?" to understanding the graph. Those are real costs, but they are costs on the signal side.

That is the signal model in plain form, and it was not what React chose. React's answer to the four costs came from inside the component model.

## React Compiler: keeping the model, cutting the waste

The React team's answer is React Compiler, once known as React Forget. It is a build-time compiler that reads components and hooks and inserts memoization automatically wherever it can prove the result is safe. You keep writing React. The compiler analyzes what each value and subtree depends on and reuses cached results when the inputs haven't changed. That's what removes most manual `memo`, `useMemo`, and `useCallback` calls: the build does the caching you used to write by hand, including in places you wouldn't have bothered.

Toggle it in the demo:

<react-cascade-demo></react-cascade-demo>

With Compiler off, raw React re-renders `Counter`, `CountDisplay`, and `StaticNote` when `count` changes. `StaticNote` takes no props, but it still gets pulled along. With Compiler on, the fair 2026 baseline, `StaticNote` is skipped automatically. Nobody added `memo`; the compiler proved the skip was safe.

Compare that with the four costs above. The compiler handles the first two directly: cascades get skipped when the compiler can prove a subtree's inputs didn't change, and the manual wrappers and dependency arrays mostly disappear. That is why comparing signals to raw React in 2026 is a straw man. The cascade that used to punish you for forgetting `memo` is handled by the build step. If you have an existing React app, enabling Compiler is the obvious first move. For most teams it is a free win.

The compiler leans on the Rules of React. Components and hooks have to be pure during render, you don't mutate props or state while rendering, and hooks are called unconditionally. Those rules are what let it reason about dependencies at build time. When code bends them, the compiler can bail out and leave that code as it was, or the behavior becomes harder to predict. There is an ESLint plugin for the rules. When it works, though, it is optimizing inside the same model: components still re-render, React still diffs, and the work is still organized at component granularity, just less of it.

The old speed gap hasn't vanished entirely. On a synthetic counter, Solid is roughly 3x faster than React with Compiler; on a realistic 200-component dashboard, it is about 1.4x faster. Once network and database latency enter the picture, the gap gets hard to notice. Raw render speed is rarely what users feel; Interaction to Next Paint (INP) is. So raw speed is not the main axis. The remaining question is what happens to the other two costs on the list.

## Why the compiler isn't enough

Compiler memoizes computations. It does not make a subscription narrower. That leaves the third and fourth costs from the list untouched, and it leaves one problem that was implicit in the second cost: the dependency graph is still inferred by a tool rather than written in the code.

**Subscriptions are still coarse.** Imagine a store with ten fields. `CountDisplay` reads `store.count` only and `NameDisplay` reads `store.name` only. If both subscribe to the whole store, either write re-renders both. A selector can run afterward to decide whether a display's slice changed, but the component still wakes and the selector still runs. Memoization may make the resulting render cheap or skip it entirely, but it starts too late. In a signal model, each field is its own signal: `CountDisplay` reads the `count` signal and subscribes to nothing else, so a write to `name` never marks it stale. Compiler cannot bridge that gap, because the missing piece isn't a cached computation. The subscription itself is too coarse.

**The component is still the unit.** Suppose `count` lives in `App` and gets passed down through `Layout` to `CountText`. When it changes, `App` has to re-render to produce the new props, and `Layout` does too. The compiler can skip siblings such as `Sidebar` whose props didn't change, but it can't skip the components that carry the changed value down the tree. With signals, the value itself can live in `CountText`; only `CountText`'s subscription is marked, and `App` and `Layout` never need to run. Context has the same shape as the store problem: any change to a context value wakes every consumer, with no selector in between. You split contexts or memoize consumers to narrow it.

The first two problems are easier to see in a small order flow:

<restaurant-system></restaurant-system>

**The graph is still implicit.** React with Compiler asks you to trust that the compiler saw the right dependencies and made the right choice. Usually it does. When it bails out, or when code bends the Rules of React, the result is harder to see, and the debugging tools are still maturing. A signal graph is built from reads that happened at runtime. If a computation read a value, the edge exists in the code; if it didn't, it doesn't. That doesn't make signals trivial to debug, but the dependency is something you wrote rather than something a compiler inferred.

The compiler makes the component model cheaper. It does not give React signals' precision: subscriptions are still coarse, the component is still the unit, and the graph is still inferred. Signals change what gets tracked in the first place.

## The trade-off in one table

Set both models side by side:

|  | React Compiler | Signals |
|---|---|---|
| **What updates** | Components whose inputs changed, minus safe subtrees the compiler skips | Computations and effects that read the changed signal |
| **Dependency graph** | Inferred at build time; implicit in the source | Built from reads at runtime; explicit in the source |
| **Subscriptions** | Component and store level unless you add selectors | Field or read level by default |
| **Pros** | Keeps existing React code and ecosystem; removes most manual memoization | Fine-grained updates by default; visible dependencies; derived state is natural |
| **Cons** | Implicit graph; doesn't fix coarse subscriptions; depends on the Rules of React; compiler debugging is less transparent | Needs a signal runtime; in React, an adapter (sometimes a build transform); smaller ecosystem outside React |
| **Best fit** | Most React apps; teams optimizing for delivery speed | Frequent updates, live dashboards, editors; greenfield projects outside React, or Signalry inside React |

## Signals outside React

The signal column in that table is not hypothetical. Signals are older than React: Knockout built on observables in 2010 and MobX in 2015. Over the last few years, most frameworks that could design their reactivity from scratch chose some version of the model.

- **Solid** was built on signals from the start (`createSignal`, `createMemo`, `createEffect`). Component functions run once to wire up DOM bindings; updates go straight to the nodes that read the changed signal.
- **Svelte 5** replaced its older reactivity with runes: `$state`, `$derived`, and `$effect`. Runes are signals in syntax, compiled into fine-grained DOM updates.
- **Vue** has had reactivity at its center since Vue 2 and rewrote it around proxies in Vue 3: `ref` and `reactive` values, `computed`, and `watchEffect`. A component's render function is tracked as an effect, so it updates only when a property it actually read changes.
- **Angular** added signals in version 16 in 2023 with `signal`, `computed`, and `effect`, and has been moving change detection toward them, including zoneless setups.
- **Preact Signals** brought the same `.value` API to Preact and React, and there is an active TC39 proposal to add signals to JavaScript itself.

The APIs differ, the shape doesn't: state is a value, reads create dependencies, writes update the readers directly. React is the big holdout. It kept components and decided to make them cheaper with a compiler instead. That bet works, but it leaves a question open: can a React codebase get the signal model without leaving React? I built Signalry to answer it.

## Why Signalry exists

I didn't build another state library because React is slow. In 2026, that argument doesn't hold up. I built it because I wanted the signal model without leaving React, and the existing options each left something out.

Zustand is small and predictable, but its store is one object with selectors on top. Components watch the whole store by default, and computed values and effects live outside the library. Jotai is great for many small atoms, but grouped state like a form or saved settings means wiring many atoms together. Preact Signals has the `.value` API I wanted, but in React it needs a Babel transform or a `useSignals()` call in every component that reads a signal, which feels bolted on. Each solved a part of the problem.

I wanted those parts together: a signal I can read anywhere, a store where every field is already a signal, and React hooks that watch one field with no build step. React Compiler makes React's re-renders cheaper, and Solid or Svelte give you signals if you are willing to rebuild around them. Signalry lets you keep React and its ecosystem while getting the same precision, plus a store and persistence built on the same idea. That combination is the one I wanted.

Signalry is that combination on one runtime. The core has no React in it:

```ts
const count = signal(0);
const doubled = computed(() => count.value * 2);
effect(() => console.log(count.value, doubled.value));
```

The graph that connects those three calls is the place to start.

## How Signalry's graph works

"Graph-based" sounds more abstract than it is. Every signal, computed, and effect is a node. Each node carries a version counter that goes up when its value changes. When an effect or computed reads a signal, the runtime records an edge from the reader to that signal. Each signal keeps its subscribers in a linked list that gets refreshed as code runs, instead of allocating a new set on every effect run.

A write happens in three steps. The signal bumps its version and marks its subscribers. Queued effects are drained synchronously by default, or at the end of a `batch()`. Before an effect runs, it checks the versions of everything it depends on. If none of them actually changed since its last run, it doesn't run. That validation is what keeps a diamond from running the bottom node twice, and what lets a batch that changes a value and changes it back leave an effect asleep.

`computed` is lazy and versioned. It recalculates the next time someone reads it after a source changes, not eagerly on every write. If the new value equals the previous one, using `Object.is` or your own `{ equals }`, it keeps the old value and the old version. Downstream computeds and effects see no change and stay idle. When its last observer is disposed, a computed detaches from its sources and recomputes on the next read; `{ eager: true }` keeps it warm, and `{ unobserved }` runs cleanup when it loses its last observer. If a computation throws, the error is stored and rethrown on read until a source change retries it.

A few guardrails keep a broken graph from taking the page with it. Computed chains stop at 1,024 frames with a clear error instead of overflowing the stack, and an effect that keeps waking itself stops after 100 iterations. `peek()` reads without subscribing, `untracked()` runs a callback without recording reads, and `action()` batches writes and keeps reads untracked. `onCleanup()` and `createRoot()` give effects ownership and teardown.

The other place I got tired of boilerplate was async: an ID changes mid-fetch, two requests race, the wrong one wins. `asyncComputed` runs on the same graph. It tracks signals read before the first `await`, aborts the previous run through `AbortSignal` when a newer one starts, and keeps the last successful value while the next request loads. It exposes signals for `pending`, `settled`, `failed`, and `error`, plus methods like `refresh()` and `abort()`:

```ts
const userId = signal(1);
const user = asyncComputed(async (abort) => {
  const id = userId.value; // tracked before the first await
  const res = await fetch(`/api/users/${id}`, { signal: abort });
  return res.json();
});
```

Signal subscriptions get a fast path too. `signal.subscribe(fn)` uses a plain listener set rather than allocating a watcher node per listener. It runs immediately, batches inside `batch()`, isolates listener errors, and respects an unsubscribe that happens during notification.

Everything else in Signalry is a thin layer over this graph. Stores turn their fields into signals. DOM bindings, devtools, persistence, and the React adapter observe the same nodes. A signal created from the root package is the same node the React hooks see. There are no runtime dependencies, the core imports neither React nor the DOM, and the React entry is an optional peer that uses `useSyncExternalStore`.

## How Signalry plugs into React

React 18 can pause a render halfway through a tree, handle something urgent, and pick the render back up. If state lives outside React and changes during that pause, components rendered before the pause can read the old value while components rendered after it read the new one. The screen ends up showing two versions of the same data at once. That's tearing.

React's answer is [`useSyncExternalStore`](https://react.dev/reference/react/useSyncExternalStore). A component hands it a `subscribe` function, a `getSnapshot` function, and an optional `getServerSnapshot`. `subscribe` takes a callback, calls it when the store changes, and returns a function that stops listening. `getSnapshot` returns the value the component needs right now. While nothing has changed, repeated calls to it have to return the same value. React compares results with `Object.is` and re-renders only when they differ, then checks the snapshot again before committing anything to the screen. `getServerSnapshot` plays the same role during server rendering and the first client render; it has to match what the server saw, or hydration will disagree.

The contract is easy to break. Define `subscribe` inside a component and it becomes a new function on every render, so React resubscribes every time. Return a fresh object from `getSnapshot()` on every call and the store looks changed on every call, until React throws "The result of `getSnapshot` should be cached". [Kent C. Dodds' guide to `useSyncExternalStore`](https://www.epicreact.dev/use-sync-external-store-demystified-for-practical-react-development-w5ac0) goes through both in more detail.

Signalry's React adapter is built to keep that contract. Its subscribe functions stay the same between renders, and a snapshot stays cached until a write invalidates it. The hooks supply server snapshots too. For server rendering, `Provider` gives each request its own store and `useHydrateStore` seeds it before children read. React 18 is the minimum, and the adapter is a separate entry point: if you never import `@kiranojhanp/signalry/react`, React is not part of your bundle.

The closest library to Signalry's core is Preact Signals, so it is worth comparing the two.

## Signalry vs Preact Signals

Preact Signals has the same `.value` API, the same idea of computeds and effects, and a versioned dependency graph under the hood, so the graph itself isn't the difference. Integration, scope, and the hot path are.

- **React integration.** Preact Signals in React needs either a Babel transform or a `useSignals()` call at the top of every component that reads a signal, so React knows the component might have read one during render. Signalry uses normal hooks, `useSignalValue` and `useSetSignal`, built on `useSyncExternalStore`. There is no build step and no per-component runtime call. The trade-off is explicit: you pass the signal to the hook instead of reading `.value` directly in JSX. Reading `.value` in a component that never called the hook won't subscribe it.
- **Scope.** Preact Signals core is signals, computeds, effects, and batching. Stores and persistence are left to you. Signalry ships `createStore`, `persist`, `asyncComputed`, DOM bindings, and devtools as separate entry points on one runtime, so a signal from the core works directly with the store and hooks.
- **Hot path.** Signalry's write is a property assignment and a version bump, and its `subscribe()` is a plain listener set. Preact implements `subscribe()` with an effect internally. Signalry's graph is tuned for writes that fan out to many listeners and for large computed graphs; Preact's is leaner for a single listener. The numbers below show how that plays out.

The difference in granularity from the compiler section looks like this in a React tree. React keeps `count` in `App` and passes it down, so `App`, `Layout`, and `CountText` re-render on every increment; Compiler skips `Sidebar` because its props never change. In Signalry, `count` is a signal read only in `CountText`, so only `CountText` re-renders. React doesn't disappear in that version: a component that reads a signal through a hook still re-renders when that signal changes. What changes is which component wakes up.

<react-vs-signalry-demo></react-vs-signalry-demo>

When is Preact Signals the better fit? If your app already uses Preact, or you only need signals and no store, it is a great choice. For a React app that wants signals, a store, and persistence without a build step, Signalry is the more direct fit: one runtime, normal hooks, and no extra call in every component. The speed differences are small enough that fit matters more.

The other half of Signalry is the store. It starts with a trend worth naming.

## Why Signalry still has a store

Stores have a bad reputation in signal circles right now. The argument goes: if a signal already tracks who read it, why wrap state in a store that wakes everyone watching it whenever anything changes? The Svelte team has taken that argument furthest. It is deprecating stores for shared state in favor of runes, and its [docs now say](https://svelte.dev/docs/svelte/stores#When-to-use-stores) that stores' use cases have "greatly diminished" since Svelte 5, pointing to `$state` in a `.svelte.js` or `.svelte.ts` file instead. Stores remain mainly for complex async streams and RxJS-style interop.

For Svelte, that decision makes sense. Its old store works differently from its runes. A `writable` store holds one value and tells everyone watching it when that value changes. If the value is an object, it does not notice which property you read: an effect that reads `$user.name` still runs when `age` changes. Runes are built into Svelte's compiler and track individual reads, so keeping both meant keeping two different systems for the same job.

Signalry's store works the other way around. It is not a second system beside signals; it is made of them. When you call `createStore`, every field that is not a function becomes its own signal. The store is just a way to organize those signals: actions live on the store, `getState()` gives you a plain object with the current values, `setState()` writes through the fields, and persistence and devtools use the same signals. Writing to `store.count` changes only the `count` signal. A component that read `store.name` never wakes up. The duplication Svelte is removing with runes does not exist here: the store is a layer over signals, not a replacement for them.

That means you can use a store as much as you want. If you have one value, export a signal directly. If you have state that belongs together, with actions, a plain object to read, or persistence, a store gives it a name and a shape without giving up field-level updates. Structure when you want it, signals underneath.

The same gap the compiler left shows up with a store. `CountDisplay` reads `store.count` and `NameDisplay` reads `store.name`. If both subscribe to the whole store, either write re-renders both. If each field is a signal, changing `count` never wakes `NameDisplay`.

<field-subscription-demo></field-subscription-demo>

In Signalry, store fields are signals, so `useSignalValue(store.count)` watches one field:

```tsx
function CountDisplay() {
  const count = useSignalValue(store.count); // only re-renders when count changes
  return <span>{count}</span>;
}
```

There is no `(s) => s.count` selector to write, and changing `name` doesn't wake `CountDisplay`. A store that requires selectors can get close, but every field-level subscription becomes something you maintain, and a selector that builds a new object can quietly undo the work. In Signalry, watching one field is the default.

Zustand is the best-known store in the React world. Its model is one state object: you call `create((set) => ({ count: 0, increment: () => set(...) }))`, every write creates a new object by merging the changed fields, and components pick out what they need with selectors like `useStore((s) => s.count)`. Subscriptions fire synchronously. Computed values and effects are not built in: you derive inside selectors and use `subscribe` for side effects, and plain subscriptions need its `subscribeWithSelector` middleware. Zustand is excellent when the store is tiny and reads are synchronous.

Signalry's store starts from the fields instead, which changes three things.

- **Watching one field is the default.** `useSignalValue(store.count)` hands the field's own signal to the hook. When a value needs several fields, `useStoreSelector` and `store.subscribe(selector, listener, options)` are still there, and they compare the selected value and skip the listener when it has not changed, outside React too.
- **Derived values and effects live on the same signals.** `computed()` and `effect()` work directly on fields of the store. There is no second mechanism to learn for derived values or side effects.
- **The state object is cached and only changed keys are copied.** `setState` checks every key before changing anything, so a rejected update changes nothing. The next `getState()` copies the previous object and replaces only the keys that changed, and it returns the same object until a write invalidates it. Notifications are batched, so several writes in one tick become one notification. `getInitialState()` keeps returning the original object. Persistence is a separate entry point, `import { persist } from "@kiranojhanp/signalry/persist"`, that watches the same signals, so the core does not pay for it.

There is also a trade-off in how a store behaves during a React transition. Zustand and Signalry both read state through `useSyncExternalStore`, so if the store changes in the middle of a transition, [React restarts the update as a blocking render](https://react.dev/reference/react/useSyncExternalStore#caveats) rather than leaving the screen half-updated. React's docs also warn against showing a Suspense fallback based on a store value, because the fallback replaces content already on screen.

[Jotai takes the other route](https://blog.axlight.com/posts/why-use-sync-external-store-is-not-used-in-jotai/): Daishi Kato explains that it uses `useReducer` internally so transitions stay pending like local state, accepting brief tearing during a paused render. For state that changes often, like a live dashboard, I think a consistent screen matters more than a pending transition, so Signalry makes the same choice as Zustand.

The API shape stays familiar: `getState`, `getInitialState`, `setState` with a partial object or an updater, `subscribe`, actions stored as functions on the store, and selectors when you want them. Put the three models side by side:

| | Svelte `writable` store | Zustand | Signalry store |
|---|---|---|---|
| **State is held as** | One value per store | One state object | One signal per field |
| **A write wakes** | Everyone watching the value; `derived` can narrow it | Selectors in every component | Only the fields that were read |
| **Derived values** | `derived` stores; runes in Svelte 5 | Inside selectors | `computed()` on the same signals |
| **Side effects** | `subscribe` or runes | `subscribe` | `effect()` on the same signals |
| **Persistence** | Left to you | `persist` middleware | Separate `persist` entry on the same signals |
| **Best fit** | Older Svelte code; async streams | Tiny store, synchronous reads | Grouped state with field-level updates |

Svelte's advice follows from Svelte's architecture, and Signalry's follows from its own. For me, the point is that Signalry does not make you choose between the clarity of signals and the structure of a store. Every field is a signal, and the store is just the shape around them.

The question comes up from the React side too: if `useSyncExternalStore` is only a few functions, why use a store library at all? [Maryan Mats shows](https://maryanmats.com/blog/you-dont-need-zustand/) how to build a working React store in about thirty lines. It's worth doing once, and for a single small object that's all you need. Add field-level watching, computed values, effects, persistence with migrations, hydration, or server rendering, and you have rebuilt Signalry. React's own docs make a related point: they recommend built-in React state when possible and describe `useSyncExternalStore` as mostly useful for integrating with existing non-React code. When you do need that bridge, Signalry is the one already built. Use a store all you want.

## The numbers

The design differences above turn into different costs at runtime, and neither library wins across the board. Every library in the benchmark runs through its own public API, with no adapters filling in missing features. Native tasks ran in rotated order for five rounds in production mode. React tasks ran 15 times in development mode, timing only the update phase after mount. The machine was an Apple M1 with 8 GB of memory, macOS 27.0.1, Bun 1.2.19, captured on 2026-12-06. Lower is better. Numbers move between runs, so treat small differences as ties. The full tables, including Jotai and Legend-State, and the exact method are in the [benchmarks README](https://github.com/kiranojhanp/signalry/blob/main/benchmarks/README.md).

| Task (ms) | Signalry | Preact Signals | Zustand |
|---|---:|---:|---:|
| Write + read a signal ×1,000,000 | **1.11** | 5.89 | 54.21[^zustand-row] |
| Subscribe + dispose ×50,000 | 6.74 | 8.01 | **3.43** |
| One listener ×10,000 writes | 1.09 | **0.53** | 0.66 |
| 1,000 listeners ×100 writes | **0.67** | 4.22 | 1.07 |
| 1,000 effects ×100 writes | **2.54** | 2.62 | — |
| Computed chain, depth 100 ×2,000 | **4.80** | 7.37 | — |
| Computed chain, depth 1,000 ×200 | **6.11** | 8.87 | — |
| Computed diamond, width 100 ×1,000 | **3.17** | 3.71 | — |
| Batch 1,000,000 writes | **7.35** | 9.01 | — |
| Store `setState`, partial ×100,000 | **5.56** | — | 7.22 |
| Store `getState` ×1,000,000 | 3.84 | — | **0.32** |
| Selector notification ×100,000[^selector-row] | 41.14 | — | **8.46** |
| React, 1,000 components ×100 updates, broad selector | 47.20 | — | **43.27** |
| React, 1,000 components ×100 updates, single-field | 25.97 | — | — |

[^zustand-row]: Zustand's row measures its normal `setState()` plus `getState()` path, not a signal's `.value`. Read it as the cost of each API shape, not the same instruction implemented five ways.

[^selector-row]: Signalry normally delivers store subscribers from the microtask queue, so back-to-back writes collapse into one notification. This row drains the queue after every write so it delivers one notification per write, and includes the drain in Signalry's time. It is the least representative row in the table.

**Signal reads and writes.** In a tight loop of one million writes and reads, Signalry takes 1.11 ms against 5.89 ms for Preact Signals, about five times faster. For plain listeners, Zustand is fastest to subscribe and dispose: 3.43 ms for 50,000 cycles, since each listener is a set insert and delete. Preact wins a single listener waking 10,000 times, 0.53 ms against 1.09 ms. Signalry wins when one write fans out to 1,000 listeners: 0.67 ms against 4.22 ms for Preact and 1.07 ms for Zustand, across 100 writes. That fanout works out to about 6.7 ns per notification for Signalry, against 10.7 ns for Zustand and 42.2 ns for Preact Signals.

**Computed graphs.** On a 100-deep chain run 2,000 times, Signalry takes 4.80 ms and Preact 7.37 ms; at depth 1,000 the numbers are 6.11 ms and 8.87 ms. A 100-way diamond runs in 3.17 ms against 3.71 ms, and batching a million writes takes 7.35 ms against 9.01 ms. Version validation and the equality cutoff on computeds are what keep Signalry 1.2–1.5x ahead on the chains and diamond. Effects are essentially tied: 2.54 ms against 2.62 ms for 1,000 effects across 100 writes, and 0.83 ms against 0.80 ms to create and dispose 10,000 effects. Jotai and Legend-State take hundreds of milliseconds on the large graphs, roughly 40–90x slower; those graphs are not their target workload.

**Stores.** Zustand reads state faster, as expected: `getState()` is a property return at 0.32 ns per call over a million calls, against 3.84 ns for Signalry's version check plus cached snapshot. That only matters at very high call counts. Signalry writes partial updates faster: 5.56 ms against 7.22 ms for 100,000 partial `setState` calls, about 23%, because it updates signal fields and copies only changed keys while Zustand creates a new state object every write. Zustand wins synchronous selector notification, 8.46 ms against 41.14 ms for 100,000 notifications, though as the footnote says, that Signalry row is a deliberately worst-case shape. Plain store delivery to 1,000 listeners is a tie at 1.10 ms against 1.08 ms.

**React.** With 1,000 components on screen and 100 updates, broad store selectors are a tie: 47.20 ms for Signalry against 43.27 ms for Zustand, with overlapping run ranges (40.22–64.13 and 39.60–57.08). Swapping the stores under the hooks lands in a 43–44 ms band, so the gap isn't adapter overhead. The difference is how much a write wakes up. Watching a single field in Signalry takes 25.97 ms, about 45% less than the broad selector, because the 999 components that don't read the changed field stay asleep. Jotai's single-field path is 23.84 ms and Legend-State's is 26.84 ms, with overlapping ranges; don't read a single-digit difference as a stable ranking. These React numbers ran in development mode under happy-dom, not a real browser, so take them as relative costs, not frame budgets. The harness doesn't measure paint, layout, memory, or bundle size.

Taken together, the wins point to different jobs. Preact Signals is sharpest for a single listener and edges effect setup within noise. Zustand is sharpest for a tiny store with synchronous reads and `getState()` at its center. Signalry is built for state that many components read and update often: raw writes, one write reaching many listeners, large computed graphs, batching, and partial store writes, with each component watching only the fields it reads so untouched components stay asleep. If you are choosing on numbers alone, look at the shape of your hottest path and rerun the benchmarks on your own machine.

## The distribution argument

Numbers are only part of the decision. I think signals won the architectural argument, and React won the distribution argument.

Choosing Solid or Svelte 5 means re-evaluating routing, data fetching, charts, animation, your design system, error monitoring, and, increasingly in 2026, the LLM coding assistant your team uses. Most LLMs generate React idioms by default because React has far more training data. Bundle size tells the same story in miniature: Zustand's minimal store is about 0.27 kB gzipped, Preact Signals core is about 1.66 kB, and Signalry's core is about 4.27 kB because it carries the full signal system and ships stores, persistence, and async values together. That size buys you a package that needs no build transform and no extra store library.

My decision rules follow from that:

- **Existing React app:** enable Compiler first. Then bring in Signalry where updates are frequent enough that broad subscriptions and component-level re-renders still hurt, such as dashboards, live data, editors, and large stores.
- **Greenfield, performance-critical, small team, ecosystem breadth less important:** Solid or Svelte 5 is a strong call.
- **Greenfield where velocity, hiring, and ecosystem matter most:** React with Compiler, and Signalry on the hot paths. The advantages compound.
- **If you want signals, a store, and persistence in one small package without leaving React:** that is Signalry.

Zustand is still a good choice if you only need a tiny store with synchronous reads. Preact Signals is a good fit if you live in Preact. Jotai is built for many small atoms. Signalry is for the case in between: signals, a store, and React hooks that work together without a build step.

## What it comes down to

React Compiler closed the gap that made raw React a bad comparison. That is good for React, and for anyone who remembers debugging a missing `useMemo`. What it didn't change is the difference in model.

React's reactivity is shaped by components: state changes, components re-render, React compares the new output with the old one, and now the compiler caches whatever it can prove is safe. Signal reactivity is shaped by reads: a read records a dependency, a write bumps a version, a computed keeps its old version when the value hasn't changed, and only effects that depend on a real change run. One model makes re-renders cheaper; the other changes what has to re-render at all.

I don't think you have to choose between React's ecosystem and the precision of signals. For me, Signalry is the middle ground between those two worlds. You keep React, React Compiler, and the ecosystem around them, and you get signals, a store, and persistence on one small runtime, with hooks that need no build step. That is the balance I wanted: the precision of signals without leaving React behind.

To try it on one hot path:

```bash
npm install @kiranojhanp/signalry
```

The quick start is in the [readme](https://github.com/kiranojhanp/signalry#readme), the internals are in [reactivity.md](https://github.com/kiranojhanp/signalry/blob/main/docs/reactivity.md), and the full benchmark method is in the [benchmarks README](https://github.com/kiranojhanp/signalry/blob/main/benchmarks/README.md).
