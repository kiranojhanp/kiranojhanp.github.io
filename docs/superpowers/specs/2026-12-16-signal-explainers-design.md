# Design: Animated explainers for signals vs React post (Approach A — Web Components)

## Intent and why

The post "Signals vs React State" is an opinion piece about why Signalry exists — what frustrated me about solving state in React with existing libraries (Zustand broad subscriptions, Jotai atom model, Preact Signals requiring Babel transform / useSignals), and why I wanted one runtime where signals, stores, and React bindings share the same graph.

Readers should *see* the difference, not just read about it, inspired by Josh Comeau's why-react-re-renders interactive tree with green flashes. Need repeatable way to embed animated explainers in posts without migrating to MDX.

## Goals

- Two initial interactive demos embedded via raw HTML in existing markdown-it post:
  1. React cascade: App → Counter → BigCountNumber + Decoration tree, increment button, flash animation for re-rendering components, toggle for React.memo on Decoration, render counts.
  2. Signal graph: count signal → doubled computed → effect, plus firstName/lastName → fullName example, showing only dependents flash on write.
- Keep existing build: markdown-it with html:true already allows custom tags. Add one CSS file and one JS module, no bundler change.
- Visual style: minimal, uses existing tokens.css variables (--bg, --fg, --muted, --rule, --accent, --code-bg, --mono, --sans), muted palette with accent flash (not playful multicolor). Respects prefers-reduced-motion.
- Rewrite post as opinion piece using universal-writing: personal why, problems encountered, what Signalry does differently, when not to use it. No Codercops mention, short title "Signals vs React State".
- Reusable: future posts can use <react-cascade-demo>, <signal-graph-demo> tags.

## Non-goals

- No MDX compilation, no React in build pipeline for this iteration.
- No full documentation of Signalry API — keep it opinion/narrative, link to docs for deep dives.
- No Framer Motion or heavy animation libs — vanilla CSS keyframes + small vanilla JS.

## Anti-goals (what would make this a failure)

- Documentation tone instead of opinion piece.
- Over-engineered demo that requires Babel transform or build step change.
- Animation that doesn't teach — flash for sake of flash, or that implies signals always faster without context.
- Breaking existing site build or theme (light/dark).

## Constraints

- Site build: scripts/build.js uses markdown-it, copies src/assets to _site/assets. No bundler. Must work with copyTree.
- Base layout: src/layouts/base.hbs loads tokens.css, base.css, components.css and theme-toggle.js. Add explainers.css and explainers.js there.
- Must respect theme tokens and prefers-reduced-motion.
- Custom elements must be framework-agnostic, no dependencies, < 10kB total.

## Approaches considered

A) Web Components vanilla (picked): Register <react-cascade-demo>, <signal-graph-demo> as custom elements in src/assets/js/explainers.js. CSS in src/assets/css/explainers.css. Drop tags in markdown. Fits current build, smallest change.

B) MDX islands: Compile .mdx with esbuild/vite, React components with Framer Motion. More powerful but requires build overhaul, adds React to site deps. Deferred as future path —.web components can be wrapped later.

C) Hybrid Preact islands: Shortcode ::: that loads Preact island. Middle complexity, still needs bundler.

Picked A because user explicitly requested it and it delivers interactive explainers without build churn. Leaves path to B open: web components can later be re-implemented as MDX components.

## What to build

- src/assets/css/explainers.css: styles for demo containers, nodes, flashes, controls, using design tokens.
- src/assets/js/explainers.js: ES module defining three custom elements (react-cascade, signal-graph, plus counter-compare stretch if small). Each uses light DOM for theming, template cloning, internal state, flash via class toggling.
- Update src/layouts/base.hbs to include explainers.css and explainers.js module.
- Rewrite src/posts/introducing-signalry.md as opinion piece (title "Signals vs React State") embedding demos where concepts are taught, using universal-writing principles.
- Verify build: ./build.sh passes and _site contains assets.

## Open questions (resolved)

- User approved Approach A and clarified opinion piece not docs.
- Visual style: keep minimal monochrome, flash accent only.

## Calls for builder

- Use CSS custom props from tokens.css, no hardcoded colors that break dark mode.
- JS: avoid shadow DOM to inherit tokens; use this.innerHTML templating.
- Flash animation: add .is-flashing class that triggers keyframes, remove after 800ms.
- Reduced motion: if prefers-reduced-motion, just outline instead of flash.
