# react-use-echarts

## 4.0.6

### Patch Changes

- fd3ecf0: Maintenance release, built with the native React Compiler (Oxc) and the updated toolchain. No API, type or runtime behavior change: the JavaScript differs from 4.0.5 only in three `"use no memo"` directives, which mark hooks the compiler already left alone, and in the name of one local variable. The type declarations are identical.

## 4.0.5

### Patch Changes

- 0a5f6b7: Fix the development hint for unregistered ECharts modules, which never appeared with a development build of ECharts. The hint tells you to call `registerEchartsFull()` or `echarts.use([...])`, but it only recognized the `… is not a constructor` error of ECharts' production build. It now also recognizes the development one, `Renderer 'undefined' is not imported`. Production builds are unchanged.

## 4.0.4

### Patch Changes

- 5fdb1ce: Export `./package.json`. `import pkg from "react-use-echarts/package.json" with { type: "json" }` and `require.resolve("react-use-echarts/package.json")` now work; before, both failed with `ERR_PACKAGE_PATH_NOT_EXPORTED` because the `exports` map did not list the file. Nothing else in the package changes.

## 4.0.3

### Patch Changes

- e4535ce: Maintenance release, built with the updated toolchain and published through the reworked release workflow. No API, type or runtime behavior change: the built files are identical to 4.0.2.

## 4.0.2

### Patch Changes

- ccef6ef: Maintenance release, built with the updated toolchain. No API, type or runtime behavior change: the JavaScript differs from 4.0.1 only in how one constant is written (`Infinity` as `1e400`), and the type declarations now keep each entry's header comment.

## 4.0.1

### Patch Changes

- 427e5fc: Fix `lazyInit` never initializing a chart whose container is much larger than the part of it that can be visible. The default `threshold` was `0.1`, i.e. "10% of the container is visible" — a share that a container more than about ten times the viewport (a tall heatmap, or a wide chart inside a horizontally scrolling box) never reaches, so the chart stayed blank. The default is now `0`, the `IntersectionObserver` default: the chart initializes as soon as any part of its container comes within the `rootMargin` (still `"50px"`) of the viewport. Charts therefore initialize slightly earlier than before; pass `lazyInit: { threshold: 0.1 }` (also on `useLazyInit` and `<EChartsProvider>`) for the previous behavior.
- 7216220: Fix auto-resize cutting the entry animation short. A `ResizeObserver` reports once right after it starts observing, and the hook answered that report with `instance.resize()`, which ECharts runs with animations off — so with the default `autoResize` a chart jumped to its final state a few frames after it was created. The chart is now resized only when its size really changed: zrender measures the container first, and an unchanged width and height does nothing. The same applies when a background tab returns to the foreground, so `autoResize.onResize` is no longer called for a resync that found the size unchanged.

## 4.0.0

### Major Changes

- 502abad: v4: declarative option updates, live theme switching, a slimmer hook, and server rendering.

  **Breaking**

  - `option` is now declarative. The hook compares the structure of each new option with the previous one and applies it as a plain merge, with `replaceMerge` (a component array lost items, or a component is gone) or with `notMerge` (anything a merge cannot express), so series, components and settings you remove from the option are removed from the chart. An explicit `notMerge` or `replaceMerge` in `setOptionOpts` turns the planning off and is passed through; `setOptionOpts={{ notMerge: false }}` restores the v3 always-merge behavior. After an imperative `setOption` / `appendData`, the next `option` change replaces the chart's content.
  - A `theme` change no longer disposes and recreates the instance: it switches the live instance (`setTheme`). `instance` keeps its identity — `useEffect([instance])` no longer re-runs on theme changes — and events, loading state and group membership stay as they are. The chart is redrawn from the current `option`.
  - `theme="light"` is ECharts' default theme. A custom theme registered under the name `"light"` is only used when registered through `registerCustomTheme`.
  - The hook's return value (and `EChartHandle`) is reduced to `ref`, `instance`, `setOption`, `resize`, `dispatchAction`, `clear` and `appendData`. The pass-through wrappers `getOption`, `getWidth`, `getHeight`, `getDom`, `isDisposed`, `getDataURL`, `getConnectedDataURL`, `renderToSVGString`, `getSvgDataURL`, `convertToPixel`, `convertToLayout`, `convertFromPixel` and `containPixel` are removed, along with the `ChartFinder`, `ChartLayout` and `ChartScaleValue` types — call them on `instance` (on ECharts 6.1.0, pass an argument to `instance.getConnectedDataURL({})`).
  - A chart inside `<Activity mode="hidden">`, or inside a `<Suspense>` boundary that suspends again, keeps its ECharts instance instead of being disposed and re-created on show.
  - `useEcharts`, `<EChart>`, `UseEchartsOptions`, `UseEchartsReturn`, `EChartProps` and `EChartHandle` take an option type parameter (default: `EChartsOption`, unchanged).

  **New**

  - Typed options: `useEcharts<TOption>()` / `<EChart<TOption>>`, or project-wide by augmenting `interface Register { option: … }`.
  - `<EChartsProvider>`: app-wide defaults for `theme`, `renderer`, `lazyInit`, `setOptionOpts`, `loadingOption`, `autoResize`, `initOpts`, `followDevicePixelRatio` and `onError`.
  - `theme="auto"` follows the system color scheme, live.
  - `react-use-echarts/portal`: `useChartTooltip` and `useChartDataView` render the tooltip and the toolbox data view with React components.
  - `react-use-echarts/server` (no `"use client"`): `<EChartStatic>` and `renderChartToSVGString` render a chart to static SVG, usable in React Server Components.
  - `<EChart ssr={{ width, height }}>` renders the chart as SVG into the server HTML and hands over to the live chart on the client without a hydration mismatch.
  - `autoResize` accepts `{ throttle, onResize }`.
  - `onEvents` binds `zr:`-prefixed names (e.g. `"zr:click"`) on the zrender instance, for clicks on blank canvas; payloads are typed per event (`ZREventPayloadMap`).
  - `followDevicePixelRatio` recreates a canvas chart, at the new ratio, when `devicePixelRatio` changes.
  - `lazyInit` / `useLazyInit` forward `scrollMargin` to the `IntersectionObserver`.

  See “Migrating from v3” in the README.

## 3.3.8

### Patch Changes

- 642a78e: Maintenance release. The published files are identical to 3.3.7 apart from `package.json` metadata (version and devDependency ranges). No API, type or runtime behavior change.

## 3.3.7

### Patch Changes

- fa50f19: Maintenance release built with the current toolchain (Vite+ 1.7.0). The published files are identical to 3.3.6 apart from `package.json` metadata (version and devDependency ranges). No API, type or runtime behavior change.

## 3.3.6

### Patch Changes

- 677b58a: Stop shipping React Compiler's hot-reload cache reset in the published builds. Each compiled function (`useLazyInit` and `EChart`) started with a source-hash check that clears its memo cache when a dev server hot-swaps the file being edited. That never happens to a published file, so the check was dead weight. Both builds are about 0.2 kB smaller gzipped. No runtime behavior change.

## 3.3.5

### Patch Changes

- ae30ce9: Simplify the shipped documentation. The README says each fact once: the registration and tree-shaking guidance now sit together under "Register ECharts modules", the `JSON.stringify`-keyed props share one gotcha, and the migration guides keep only what changes. The shipped `AGENTS.md` merges its matching gotchas the same way. Documentation only — no runtime behavior change.

## 3.3.4

### Patch Changes

- 213be10: Fix instance leaks and cross-hook side effects in error and shared-element edge cases:

  - An `onError` that rethrows during chart initialization (from the initial `setOption`, `showLoading`, event binding or group assignment) no longer leaks the ECharts instance: the hook releases it before the error reaches an error boundary.
  - A hook that hasn't initialized yet (for example `lazyInit` before the chart scrolls into view) no longer applies its option, loading state, events or group to another hook's chart on the same element, and its imperative methods return their no-instance fallbacks until it initializes. Those methods now keep one identity for the hook's lifetime, including across a container element swap.
  - After an imperative `setOption` call with no `setOptionOpts` prop, moving the `option` prop to that same object no longer re-applies it.
  - The instance is still disposed when leaving its chart group throws; in development, an init error that can't be converted to a string still reaches `onError`; `mergeRefs` isolates a ref object whose assignment throws; a throwing `ResizeObserver.disconnect()` no longer leaves the shared `visibilitychange` listener attached.
  - When a tab returns to the foreground, a chart with a resize still pending from the background now resizes once instead of twice.

## 3.3.3

### Patch Changes

- 8501bc1: Correct the `echarts-for-react` comparison in the README (English and Chinese). The "Why react-use-echarts?" table no longer claims `echarts-for-react` has zero dependencies: it declares `size-sensor` and `fast-deep-equal` as runtime dependencies. The migration table now attributes `autoResize` to `echarts-for-react` 3.0.3+ instead of a 4.x release that does not exist. Documentation only — no runtime behavior change.

## 3.3.2

### Patch Changes

- b3b24bf: Maintenance release built with the current toolchain (Vite+ 1.4.0). The published files differ from 3.3.1 only in bundler-generated source-path comments (`//#region` markers became `// src/...` lines, `//#endregion` markers were dropped, and the type declarations no longer carry them) and in `package.json` metadata (version and devDependency ranges). No API, type or runtime behavior change.

## 3.3.1

### Patch Changes

- 7ccfc74: Correct the shipped documentation. The README (English and Chinese) drops the v1 migration row claiming an `engines.node >=20` floor that no release declared (3.3.0 removed `engines` altogether) and states that `require(ESM)` needs Node.js 22.12+. The README and the shipped `AGENTS.md` both note that invalid `lazyInit` observer settings log via `console.error` rather than `onError`. `AGENTS.md` also says neither build needs a `process` global (the development build only reads it behind a `typeof` guard) and adds the lazy-init latch semantics, the `onError` routing rules and the `onChartReady`-style pattern that 3.1.8 described. The `EChartProps` JSDoc in the type declarations now names `dangerouslySetInnerHTML` alongside `children` as excluded. Documentation only — no runtime behavior change.

## 3.3.0

### Minor Changes

- 401998c: The main entry now ships two builds, and neither needs a `process` global, so loading the package as raw ESM no longer throws `ReferenceError: process is not defined`. `dist/index.js` (the `default` export condition) is a production build with the dev-only warnings removed (about 1 KB smaller gzipped). `dist/development/index.js` (the new `development` condition) keeps the warnings, and consumers' Node-based test runs (`NODE_ENV=test`) still silence them. Vite, webpack, Rspack, Next.js (webpack and Turbopack) and Vitest select the development build automatically in dev. Setups that do not set the `development` condition by default (esbuild, Bun, Parcel's default resolver) now resolve the production build and no longer show dev-only warnings; add the `development` condition to keep them.

### Patch Changes

- cca8cf9: The published package no longer declares `engines.node`. That range only described this repository's build tooling, yet package managers applied it to consumers' installs: npm and pnpm printed unsupported-engine warnings, and Yarn 1 refused to install on Node.js versions outside it. The library is browser-only ESM, so the range now lives in `devEngines.runtime`, which consumers' installs ignore.

## 3.2.3

### Patch Changes

- 9abf05e: `lazyInit` / `useLazyInit` now latch when any record in an IntersectionObserver batch intersects. Previously only the first record was read, so a batch holding a stale non-intersecting record ahead of the current intersecting one was ignored, and a container that then stayed in view never initialized the chart.
- 1e39f51: Switching `lazyInit` from `false` to `true` no longer disposes a chart that already initialized eagerly; `useLazyInit` likewise keeps `isInView` true once an element was attached in eager mode. Lazy mode now only defers what has not initialized yet, matching `<img loading>` and react-intersection-observer's `skip`. Enabling lazy mode before any container is attached still defers as before.
- a8cbc0b: `setOptionOpts` is now compared by value (keyed by its `JSON.stringify` output, like `theme` and `initOpts`). An inline `setOptionOpts={{ replaceMerge: ["series"] }}`, or any opts object with a nested `replaceMerge` array or `transition` object, no longer re-runs `setOption` on every render. As a result, what an imperative `setOption`, `clear` or `appendData` leaves on the chart now survives unrelated re-renders whether or not `setOptionOpts` is referentially stable, and lasts until the next real prop change: a new `option` reference or a changed `setOptionOpts` value. Before, an inline `setOptionOpts` made the next re-render re-apply the declarative option.

## 3.2.2

### Patch Changes

- fba0a3d: Fix `getConnectedDataURL()` called without options. ECharts 6.1.0 reads `opts.type` without defaulting `opts`, so the documented no-argument call threw a `TypeError` (routed to `onError`, or rethrown without one) instead of returning the image. The hook now passes `{}` when no options are given.
- 7774c5f: Fix `onError` going stale on React 19.2 when the chart lives inside a `memo()` or `forwardRef` component — for example `memo(EChart)`, or a memoized component that calls `useEcharts`. Errors raised inside effects (init, option sync, loading, events, group, auto-resize, cleanup) kept going to the `onError` from the first render, because React 19.2.x never refreshes `useEffectEvent` callbacks in those components (fixed upstream in React 19.3). The library now reads the latest `onError` from a ref instead, so the peer range stays `react ^19.2.0`.

## 3.2.1

### Patch Changes

- c78ae08: Document in the README and the shipped `AGENTS.md` that, since 3.2.0 binds `onEvents` handlers through proxies, calling `instance.off(name, yourHandler)` no longer removes a listener bound through `onEvents` — remove the entry from `onEvents` instead. Documentation only — no runtime behavior change.

## 3.2.0

### Minor Changes

- 50fab12: Add `convertToLayout` (ECharts 6.0) to the imperative API and the `<EChart>` handle, returning the new exported `ChartLayout` type, and forward the optional coordinate-system `opt` argument (e.g. matrix `{ clamp, ignoreMergeCells }`) that ECharts 6 accepts on `convertToPixel` / `convertFromPixel`. `ChartFinder` now accepts every documented `<componentType>Index | Id | Name` key — such as `calendarIndex`, `polarIndex` and `singleAxisIndex` — which ECharts' own finder typing omits.
- 5eccc32: Type more of the events documented by ECharts in `EChartsEventPayloadMap`, so their handler `params` are inferred instead of falling back to `any`: `legendselectchanged`, `legendselected`, `legendunselected`, `legendselectall`, `legendinverseselect`, `legendscroll`, `datazoom` (including the batched `{ batch: [...] }` form emitted by inside zoom), `timelinechanged`, `timelineplaychanged`, `rendered` and `finished`. `selectchanged` now uses ECharts' `SelectChangedEvent` type instead of the deprecated `SelectChangedPayload`; both have the same shape.
- d6b3560: Use ECharts 6's own themes for the `"light"` and `"dark"` built-ins. `"dark"` is now the dark theme that `echarts/core` registers itself, and `"light"` resolves to ECharts' `"default"` theme; neither needs `registerBuiltinThemes()` any more, and the misleading dev warning claiming `"dark"` would fall back to the default theme is gone. `registerBuiltinThemes()` now registers only `"macarons"` and no longer overwrites ECharts' dark theme with the ECharts 5 palette, which also shrinks the `themes/registry` entry. Charts using `"light"` or `"dark"` therefore render with the ECharts 6 palette instead of the ECharts 5 one. To keep the old look, use the theme ECharts ships for that purpose, `echarts/theme/v5.js` (registered as `"v5"`), as described in the ECharts 6 upgrade notes.
- 7fa0f0e: `onEvents` handlers no longer need to be memoized. Each event name is now bound once to a proxy that calls the handler from the latest render, so inline objects and inline lambdas no longer trigger an `off()`/`on()` rebind on every render, and handlers never see stale props between a render and the rebind. A rebind now happens only when an event name is added or removed, a `query` changes (compared shallowly, so inline `{ seriesIndex: 0 }` objects no longer rebind), or a `context` reference changes. Because ECharts now receives the proxy rather than your function, calling `instance.off(name, yourHandler)` directly no longer removes a listener bound through `onEvents`; remove the entry from `onEvents` instead.

### Patch Changes

- ffbf370: Stop shipping JSDoc comments in the published JavaScript. API documentation still ships in the `.d.ts` files that editors read, so IntelliSense is unchanged, while `dist/index.js` drops from about 13.5 KB to about 7.1 KB gzipped. The `"use client"` directive and the `@__PURE__` annotations that bundlers use for tree-shaking are kept.
- 6e4a30d: Pass custom `theme` objects straight to `echarts.init`, as the ECharts API documents, instead of registering each distinct object globally under a generated `__custom_theme_N` name. ECharts never unregisters themes, so apps that build theme objects dynamically no longer grow ECharts' process-wide theme registry. Rendering is unchanged, and a content-equal inline theme object still does not recreate the chart.

## 3.1.11

### Patch Changes

- bacc088: Raise the declared Node.js tooling floor on 22.x from 22.18 to 22.19, matching the `size-limit` 14 requirement introduced with the latest development dependency refresh: Node.js 22.19+ on 22.x, 24.11+ on 24.x, or 26+. The CI job that guards the 22.x minimum now pins 22.19.0 so the tested floor and the declared floor stay identical.

## 3.1.10

### Patch Changes

- Rebuild the package with Vite+ 0.3.1 and refreshed build dependencies, using the current TypeScript 7 declaration-generation configuration. No public API or runtime behavior changes.

## 3.1.9

### Patch Changes

- f2dc2a7: Let React Compiler optimize `<EChart>` again. The component read the container callback ref as `chart.ref` directly inside JSX, which the compiler treats as accessing a ref during render — it bailed out and emitted the component uncompiled. Destructuring the ref before the return restores compilation (the emitted component now carries its memo cache), so `<EChart>` no longer re-creates its container props object and `useEcharts` argument on every render.

  No API or behavior change. Consumers that only import `useEcharts` are unaffected; `<EChart>` users gain the memoization at a cost of roughly 0.65 kB min+gzip.

- f2dc2a7: Return a referentially stable object from `useEcharts`. `useChartCore` already memoizes the imperative API it hands back, but `useEcharts` re-spread it into a fresh `{ ref, ...chart }` literal on every render, so callers received a new identity each time even when nothing changed. The merge is now wrapped in `useMemo`, matching how `useChartCore` caches its own return.

  The hook result can now be used directly in a dependency array. In practice this also stops `<EChart>` from re-creating and re-assigning its imperative handle on every render, since that handle's `useImperativeHandle` deps are keyed on the hook result.

## 3.1.8

### Patch Changes

- 11b6af2: Refresh the published documentation to match the implementation precisely. The README and the shipped `AGENTS.md` now state the exact `JSON.stringify` keying semantics for `initOpts` and custom `theme` objects (serialization is non-canonical, so property insertion order affects the key), that lazy init forwards only `root` / `rootMargin` / `threshold` to the `IntersectionObserver` (`scrollMargin` is not supported), the full `onError` coverage including the deliberately bare `off()` during dynamic event rebinding, and the `onChartReady`-style migration pattern via the reactive `instance` field. The README quick start was also deduplicated against the module-registration section.

  Documentation only — no runtime behavior change.

## 3.1.7

### Patch Changes

- b63a923: Build and validate the package with TypeScript 7 using a dedicated library project, and strengthen the public-entry and browser visibility-resume test contracts.

## 3.1.6

### Patch Changes

- ec88ff1: Document the `useLazyInit` fallback for malformed observer options. An out-of-range `threshold`, a unit-less `rootMargin`, or a non-Element `root` makes the `IntersectionObserver` constructor throw; the hook catches it, logs via `console.error`, and degrades to eager init so the chart still renders instead of staying blank. This was already the behavior — it is now described in the published type declarations and in both READMEs.

  Also widened the `mergeRefs` description in the shipped `AGENTS.md` to cover React 19 cleanup-returning callback refs and the skipped `null` / `undefined` entries.

  Documentation only — no runtime behavior change.

## 3.1.5

### Patch Changes

- 23c230d: Align the declared Node.js tooling range with the installed Vite+, Babel, and size-limit requirements: Node.js 22.18+ on 22.x, 24.11+ on 24.x, or 26+.

## 3.1.4

### Patch Changes

- 3a05393: Upgrade the Vite+ toolchain to 0.2.7 and refresh compatible development dependencies. No API changes — static checks, tests, package validation, and size budgets pass on the updated toolchain.
- 8197957: Bump dev dependencies: @types/node 26.1.2, react-router-dom 7.18.2, pnpm 11.18.0. No API changes — static checks, unit tests, library build (attw + publint) and size budgets verified on the new versions.

## 3.1.3

### Patch Changes

- 0a0c4bf: Bump dev dependencies: playwright 1.62.0, size-limit 13.0.1, pnpm 11.17.0. No API changes — size budgets and browser smoke tests verified on the new versions.

## 3.1.2

### Patch Changes

- 2a388bc: Upgrade Vite+ toolchain to 0.2.6 (Vite 8.1.5, Rolldown 1.2.0, tsdown 0.22.13, Oxlint 1.75.0, Oxfmt 0.60.0) and bump dev dependencies (@vitejs/plugin-react 6.0.4, happy-dom 20.11.1, publint 0.3.22). No API changes — dist is rebuilt on the updated toolchain.

## 3.1.1

### Patch Changes

- c968606: Correct axis-break event typings so action names are no longer advertised as events, and widen `convertToPixel` input typing to match ECharts coordinate tuples with nested or nullish values.

## 3.1.0

### Minor Changes

- ff8efdc: Apply every new `option` reference so nested ECharts data mutations exposed through a
  new top-level object are not skipped by shallow comparison.

  Forward native `div` attributes from `<EChart />` to its container, including ARIA,
  data attributes, focus properties, and DOM event handlers.

## 3.0.3

### Patch Changes

- 27abd1b: Publish maintenance updates for the Vite+ toolchain, pnpm package manager declaration, Shiki packages, and refreshed transitive dependency resolutions.

## 3.0.2

### Patch Changes

- cb66554: Move the examples/showcase build output to `site-dist/` so it no longer shares `dist/` with the published library build.

## 3.0.1

### Patch Changes

- 4a969f5: Publish documentation and example polish together with Shiki and Node types maintenance updates.

## 3.0.0

### Major Changes

- 01729b3: Remove the deprecated `react-use-echarts/core` subpath. It has been a plain alias
  of the default modular entry since v2.1; import from `react-use-echarts` instead.

  Refresh the Quick Start so first-run examples register ECharts modules before
  rendering and give the chart container an explicit size. Rename the selective
  registration example away from the old `/core` terminology.

## 2.2.2

### Patch Changes

- 6c61c6a: Publish maintenance updates for the Vite+ 0.2 toolchain, CI workflows, and dev dependency metadata.

## 2.2.1

### Patch Changes

- a179fd6: Dependency maintenance: bump transitive `ws` to 8.21.0 (fixes GHSA-58qx-3vcg-4xpx, moderate — test toolchain only) and update `packageManager` to pnpm 11.5.3. No runtime changes.

## 2.2.0

### Minor Changes

- 91fde60: DX: re-export option types, route chart-group errors through `onError`, and add a dev hint for missing ECharts registration.
  - **Re-export option types** — `EChartsOption`, `SetOptionOpts`, and `ResizeOpts` are now re-exported from `react-use-echarts`, so you can import them alongside the library's own types instead of reaching into the `echarts` package directly. Pure type re-exports: zero runtime cost, no `echarts` side-effect import.
  - **Group error routing** — chart-group linkage (`updateGroup` → `echarts.connect` / `disconnect`) now routes failures through the shared `onError` callback, consistent with every other instance call. Previously a `connect` / `disconnect` throw could escape the effect.
  - **Missing-registration dev hint** — in development, when `echarts.init` fails with a `… is not a constructor` error (the most common modular-entry pitfall), the library logs a one-time hint pointing to `registerEchartsFull()`. Gated on `process.env.NODE_ENV`, so it is stripped from consumer production builds.

## 2.1.4

### Patch Changes

- 1058e7d: Docs & npm metadata: add a README hero image, minzipped-size and types badges, a live-demo link, and an `echarts-for-react` comparison table. Point `homepage` at the live showcase and expand `keywords` for discoverability. No library code changes.

## 2.1.3

### Patch Changes

- 4f81046: robustness + perf + type hardening:

  - visibility-coordinator: isolate each `visibilitychange` subscriber in its own
    try/catch. The coordinator runs a single shared document listener for every
    chart, so a callback that throws (e.g. a consumer `onError` that rethrows from
    the resize path) previously aborted the loop and starved every later chart's
    foreground resize resync. Mirrors merge-refs' per-callback isolation.
  - event-utils: `eventsEqual` now uses a two-pass key walk (mirroring
    `shallowEqual`) instead of allocating a key-union `Set` per call. This path
    runs on every render when `onEvents` is an inline object literal, so the change
    removes a per-render allocation for charts with inline event handlers.
    Behavior is identical (verified by the existing eventsEqual suite).
  - types: `EChartsEventConfig`'s object form marks `handler` / `query` / `context`
    `readonly`, matching the library's `ReadonlyArray` / `ReadonlySet` house style.
    Compile-time only — no runtime or usage change.

  vp check + test green (100% coverage, 282 pass), attw/publint pass, size-limit under budget.

## 2.1.2

### Patch Changes

- eb111ad: Dev-mode console warnings are now strippable from consumer production bundles. The published entries (`index`, `core`, `preset-full`) preserve `process.env.NODE_ENV` instead of baking the library's build-time value, so each consumer's bundler dead-code-eliminates the dev-only warnings in their production build (~0.6 KB gzip) while keeping them in development. Also trims a per-render allocation in the chart hook's imperative-API ref sync, collapses the deprecated `core` entry to a thin re-export of the default entry, and removes an unused internal `isInGroup` helper. No public API changes.

## 2.1.1

### Patch Changes

- 01b0fd8: Maintenance release. Upgrade the Vite+ build toolchain 0.1.22 → 0.1.23 (Vite 8.0.14, Rolldown 1.0.3, Vitest 4.1.7, Oxlint 1.67, Oxfmt 0.52) and refresh dev dependencies (`@arethetypeswrong/cli`, `@babel/core`, `react-router-dom`). Internal-only changes: removed redundant type assertions in the imperative API (public types and runtime behavior unchanged), and added `promise`/`import` lint guards plus a coverage threshold gate. No changes to the published API or runtime output.

## 2.1.0

### ⚠️ Breaking change

- The default `react-use-echarts` entry no longer side-effect-imports `"echarts"`. Production minifiers (Rolldown/Oxc, Rollup) drop ECharts' ~36 top-level `use([...])` registrations as pure because the upstream package's `sideEffects` field is non-conforming — the bundled output ends up with an empty zrender painter registry and `new ECharts(…)` throws `TypeError: ka[a] is not a constructor` on first init. The library is now fully modular, matching `vue-echarts` / `nuxt-echarts` / `react-chartjs-2`. Consumers must register the modules they need **before** the first `useEcharts()` render.

  **Quickest migration** — equivalent to v2.0's automatic full-set registration, one line at app entry:

  ```ts
  import { registerEchartsFull } from "react-use-echarts/preset-full";
  registerEchartsFull();
  ```

  **Tree-shake-friendly migration** — selective registration, recommended for production:

  ```ts
  import * as echarts from "echarts/core";
  import { LineChart } from "echarts/charts";
  import { GridComponent, TooltipComponent } from "echarts/components";
  import { CanvasRenderer } from "echarts/renderers";
  echarts.use([LineChart, GridComponent, TooltipComponent, CanvasRenderer]);
  ```

  Hook / component / type API is unchanged.

### Minor Changes

- New subpath entry `react-use-echarts/preset-full` exporting `registerEchartsFull()` — a one-line registrar that calls `echarts.use(...)` with every built-in chart, component, renderer and feature. Drop-in replacement for v2.0's implicit `import "echarts"`, but as an explicit call so production minifiers preserve the registration chain.

- `react-use-echarts/core` is now a deprecated alias of the default entry. Both entries are identical (fully modular) since v2.1; `/core` will be removed in v4. Migrate `from "react-use-echarts/core"` imports to `from "react-use-echarts"` at your convenience.

- `package.json` `sideEffects` flipped from `["./dist/index.js"]` to `false`. The library is now fully tree-shakable — bundlers will no longer pull `dist/index.js` into the graph unless something is actually imported from it.

## 2.0.0

### Major Changes

- Callback-ref API. `useEcharts` now takes `(options)` only and returns `{ ref, instance, …imperativeAPI }`. Attach the returned `ref` to your container: `<div ref={ref} />`. The previous `useEcharts(refObject, options)` signature has been removed; there is no codemod.

  - `useLazyInit` mirrors the new shape: `useLazyInit(options) → { ref, isInView }`.
  - `instance` is now a reactive field — `useEffect([instance], …)` subscribes to the lifecycle of the underlying ECharts instance. `getInstance()` is removed.

- New utility `mergeRefs(...refs)` — composes `RefObject`, legacy callback refs, and React 19 cleanup-callback refs into one callback ref. Each ref invocation/cleanup runs in isolation; a throwing third-party ref cannot strand the chart.

- `<EChart>` imperative handle now exposes the new `EChartHandle` type (`Omit<UseEchartsReturn, "ref">`). The container `ref` field is intentionally stripped from the handle — external callers can no longer reassign the chart's DOM element via `handle.ref(otherNode)`. Migrate `useRef<UseEchartsReturn>(null)` to `useRef<EChartHandle>(null)` for `<EChart ref>`.

- Drops the internal `useRefElement` polling bridge in favor of React 19 callback-ref + state. One fewer effect, one fewer render on mount.

- Engines: requires Node `>=22`. React peer remains `^19.2.0`, ECharts peer remains `^6.0.0`. ESM-only (unchanged).

### Patch Changes

- `eventsEqual` now correctly handles `EChartsEvents` entries explicitly assigned `undefined` (the index signature is `EChartsEventConfig | undefined`) — previously crashed with `TypeError: Cannot read properties of undefined (reading 'handler')` when toggling an event between defined and undefined under the same key.
- `setOption` / `showLoading` lifecycle attempts now record `lastAppliedRef` / `lastLoadingRef` via `try/finally` even when ECharts throws, so the dedicated Option-Sync / Loading-Toggle useEffects don't immediately replay the same failing call on the same mount and fire `onError` twice.
- `useLazyInit` toggling `lazyInit` from `false` to `true` at runtime now correctly resumes observation (previously the initial `useState(!isLazyMode)` snapshot left visibility permanently `true`).

## 1.6.1

### Patch Changes

- 905ac53: Fix `sideEffects: false` causing bundlers to tree-shake `import "echarts"` from the default entry, leaving the global ECharts registry empty and producing `TypeError: xa[a] is not a constructor` (or similar) at `echarts.init`.

  Switch to a whitelist that preserves the side-effect import in `dist/index.js` (consumer-side) and `src/index.ts` (this repo's showcase). The `/core` and `/themes/registry` sub-entries remain fully tree-shakable since they're not in the whitelist.

  Regression introduced when `import "echarts"` was added to the default entry alongside the `/core` sub-entry without updating the package-level `sideEffects` field.

## 1.6.0

### Minor Changes

- 69ad0cc: Migrate internal effect-context error routing to React 19.2's stable `useEffectEvent`. The 10-field `LatestConfig` ref-sync bridge in `useChartCore` is replaced by direct closure capture for snapshot-at-init fields and `useEffectEvent` for cross-effect `onError` routing; only `setOptionOpts` and `onError` remain in a 2-field `ImperativeLatest` ref (used by the imperative API, which cannot call `useEffectEvent`). `useResizeObserver`'s `onErrorRef` is replaced by the same pattern.

  Bumps `react` peer dependency to `^19.2.0` (required for stable `useEffectEvent`).

  No public API change.

## 1.5.1

### Patch Changes

- e228774: Refresh dev toolchain — no runtime / API changes.

  - `@vitejs/plugin-react` → ^6.0.2
  - `react-router-dom` → ^7.15.1 (examples app only)
  - `@types/node` → ^25.8.0
  - `publint` → ^0.3.21

  Published bundle is bit-identical to 1.5.0; bump is purely to keep release cadence in sync with the upstream toolchain refresh.

## 1.5.0

### Minor Changes

- 20fd1d9: Add tree-shakable `react-use-echarts/core` subpath entry.

  The default entry now imports `"echarts"` as a side-effect to preserve its zero-config behavior (every chart and component pre-registered). The new `/core` entry skips that import, letting consumers register only the modules they need via `echarts.use([...])` for substantially smaller production bundles. Both entries share the same public API — only the import path differs.

  ```tsx
  import * as echarts from "echarts/core";
  import { LineChart } from "echarts/charts";
  import { GridComponent } from "echarts/components";
  import { CanvasRenderer } from "echarts/renderers";
  echarts.use([LineChart, GridComponent, CanvasRenderer]);

  import { useEcharts, EChart } from "react-use-echarts/core";
  ```

  This is fully backwards-compatible: the default entry's behavior is unchanged.

## 1.4.1

### Patch Changes

- b0b56dd: Document `EChartsEventHandler` and the re-exported `Payload` type in the README's "All exported types" comment. Both have been exported from the package since 1.4.0 (and earlier for `EChartsEventHandler`); only the inline reference list was missing them.

## 1.4.0

### Minor Changes

- 5e3f80a: Expand the imperative API surface and fix a `clear()` dedup regression.

  **New `useEcharts` return methods**

  - Lifecycle: `appendData(params)` (drift-aware — drops dedup memory so the next shallow-equal `option` rerender re-applies)
  - Read / introspect: `getOption()`, `getWidth()`, `getHeight()`, `getDom()`, `isDisposed()`
  - Export: `getDataURL(opts?)`, `getConnectedDataURL(opts?)`, `renderToSVGString(opts?)`, `getSvgDataURL()`
  - Coordinate conversion: `convertToPixel(finder, value)`, `convertFromPixel(finder, value)`, `containPixel(finder, value)`

  **Signature change**

  - `resize()` now accepts an optional `ResizeOpts` argument (`{ width?, height?, animation?, silent? }`) — passes through to ECharts' native `resize`.

  **Bug fix**

  - `clear()` now resets the internal `lastAppliedRef`. Without this, calling `clear()` and then rerendering with a shallow-equal-but-new-reference `option` would be silently skipped by the option-sync dedup and leave the chart blank.

  **New exported types**

  - `ChartFinder`, `ChartScaleValue` — convenience types for the coordinate-conversion methods.

  **Excluded from this batch (intentional, to avoid conflicts with declarative props)**

  - `dispose` (managed by hook lifecycle), `setTheme` (`theme` prop), `showLoading` / `hideLoading` (`showLoading` + `loadingOption` props), `getZr` / `renderToCanvas` / `getDevicePixelRatio` (low-frequency; reach for `getInstance()` if needed).
