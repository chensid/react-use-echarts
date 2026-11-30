# react-use-echarts

React hooks & component for Apache ECharts. Interactive charts run in the browser; `react-use-echarts/server` and `<EChart ssr>` render static SVG on the server.

Peer deps: `react` 19.2+, `react-dom` 19.2+, `echarts` 6.x

Distribution: ESM-only (since 1.3.0). No Node.js requirement for consumers; the Node.js range in `devEngines.runtime` applies only to developing this repo.

## API Quick Reference

### `useEcharts<TOption>(options)` → `{ ref, instance, setOption, resize, dispatchAction, clear, appendData }`

Options: `option` (required), `theme` (name, `"auto"` or object), `renderer` (`'canvas'`|`'svg'`, default `'canvas'`), `lazyInit` (default `false`), `group`, `setOptionOpts`, `showLoading` (default `false`), `loadingOption`, `onEvents`, `autoResize` (`boolean | { throttle?, onResize? }`, default `true`), `initOpts`, `followDevicePixelRatio` (default `false`), `onError`

- `ref` — `RefCallback<HTMLDivElement>` to attach to the container
- `instance` — `ECharts | undefined` (reactive — defined after init, undefined before/after dispose); for an `onChartReady`-style callback, use `useEffect(() => { if (instance) onReady(instance); }, [instance, onReady])` — an `<EChart>` object ref is imperative-only and does not notify
- `setOption(option, opts?)` — update chart config
- `resize(opts?)` — manual resize trigger
- That is the whole return value. Everything else is on the instance: `instance?.getOption()`, `instance?.getDataURL()`, `instance?.convertToPixel(…)`, … (the v3 wrappers `getOption`, `getWidth`, `getDataURL`, `convertToPixel`, etc. were removed in v4)
- `dispatchAction(payload, opt?)`, `clear()`, `appendData(params)` — routed through `onError` like `setOption` / `resize`
- `TOption` defaults to `EChartsOption`; narrow it per call (`useEcharts<ComposeOption<…>>`) or project-wide by augmenting `interface Register { option: … }` in `declare module "react-use-echarts"`
- The returned object is referentially stable — its identity only changes when `instance` or the container element changes, so it can go straight into a dependency array

### `<EChart />` Component

All `useEcharts` options as props + native `div` attributes (`id`, `role`, `aria-*`, `data-*`, DOM events, etc.; excluding `children` and `dangerouslySetInnerHTML`) + `style` (default `{ width: '100%', height: '100%' }`), `className`, `ssr` (`{ width, height }` — render the chart as SVG into server HTML; the live chart replaces it on the client), `ref` (typed `Ref<EChartHandle>` — same imperative surface as `UseEchartsReturn` minus the container `ref` field, which `<EChart>` owns)

### Other Exports

- `<EChartsProvider>` — from `'react-use-echarts'`; defaults for `theme`, `renderer`, `lazyInit`, `setOptionOpts`, `loadingOption`, `autoResize`, `initOpts`, `followDevicePixelRatio`, `onError`. A chart's own non-`undefined` option wins wholesale; `loadingOption` is shallow-merged. Providers nest
- `useChartTooltip(render)` → `{ formatter, portal }` and `useChartDataView(render)` → `{ optionToContent, portal }` — from `'react-use-echarts/portal'`; put the callback into the option (`tooltip.formatter` / `toolbox.feature.dataView.optionToContent`) and render `portal` in the same component. React content with context/state inside ECharts' DOM; HTML tooltips only. The callbacks are typed as ECharts declares them (assignable as is); a type argument only narrows `render`'s parameter
- `EChartStatic` (`option`, `width`, `height`, `theme?`, `locale?`, `useViewBox?` + `div` attributes), `renderChartToSVGString(option, { width, height, … })`, `registerEchartsFull()` — from `'react-use-echarts/server'`; the only entry without `"use client"`, usable in React Server Components. The SVG renderer must be registered in the server module graph. It has its own `Register` interface (`declare module "react-use-echarts/server"`): augmenting `"react-use-echarts"` does not narrow `EChartStatic`
- `isBuiltinTheme(name)`, `isKnownTheme(name)`, `registerCustomTheme(name, config)` — from `'react-use-echarts'`
- `mergeRefs(...refs)` — compose multiple refs (RefObject, legacy callback ref, or React 19 callback ref returning a cleanup) into one callback ref; `null` / `undefined` entries are skipped, and throws are isolated per-ref so a misbehaving 3rd-party ref can't strand the chart
- `registerBuiltinThemes()` — from `'react-use-echarts/themes/registry'` (separate entry, ~7KB macarons theme JSON)
- `registerEchartsFull()` — from `'react-use-echarts/preset-full'`; one-line registrar that calls `echarts.use(...)` with every built-in chart, component, renderer and feature. Call once at app entry.
- `useLazyInit(options)` → `{ ref, isInView }` — standalone lazy-init hook; enabled mode defaults to `rootMargin: '50px'` and `threshold: 0.1`

## Gotchas

- **Container needs explicit width/height** — chart won't render in a zero-size div
- **ECharts modules must be registered before first render** — the library does **not** auto-register anything. Call `registerEchartsFull()` at app entry for an everything-included experience, or `echarts.use([...])` selectively for tree-shake-friendly builds. Forgetting this shows up as `Renderer 'undefined' is not imported` or a silently blank chart.
- **Dev-only warnings ship in a `development` export-condition build** — Vite, webpack, Rspack, Next.js and Vitest resolve it in dev; esbuild, Bun and default Parcel get the production build (no warnings) unless the `development` condition is added. Neither build needs a `process` global
- **Legacy `/core` imports are gone in v3** — use `from 'react-use-echarts'`; the old `react-use-echarts/core` alias was removed.
- **`option` is reference-reactive and declarative** — a new reference auto-triggers `setOption`; in-place mutation is not observed. The hook compares the option's structure with the previous one: plain merge when nothing was removed, `replaceMerge` for component types that lost items, `notMerge` otherwise — so a removed series/component disappears without `setOptionOpts`. Don't add `notMerge: true` out of habit: an explicit `notMerge` / `replaceMerge` in `setOptionOpts` turns the planning off. With `media` rules or timeline `options`, any removal is a `notMerge`, and so is whatever changes which of them applies (a `media` query, the number of rules / options, `timeline.currentIndex`); an existing position of a component array switching between a component and a hole (`[a, b]` ↔ `[, b]`) is a `notMerge` too. With `graphic` `$action` the chart is never rebuilt, only `replaceMerge` is used — a rebuild it needed is done by the first option without `$action`
- **`setOptionOpts`, `initOpts` and custom theme objects are `JSON.stringify`-keyed** — value-equal inline objects (including nested `replaceMerge` arrays) count as unchanged; serialization is not canonical, so property order affects the key. A changed `setOptionOpts` re-applies `option`; a changed `initOpts` or `renderer` recreates the instance; a changed theme switches the live instance (`instance` keeps its identity; interaction state is reset as with `notMerge`). Memoize to avoid repeated serialization, and never mutate in place
- **Imperative `setOption` / `clear` / `appendData` last until the next real prop change** — unrelated re-renders keep them; a new `option` reference or changed `setOptionOpts` value re-applies the declarative option (replacing, not merging into, what an imperative `setOption` / `appendData` left)
- **Only `"macarons"` needs registration** — `"dark"` is ECharts 6's own theme and `"light"` is the default theme; `"auto"` follows `prefers-color-scheme` live. Call `registerBuiltinThemes()` from `'react-use-echarts/themes/registry'` once before using `"macarons"`
- **`onEvents` supports two forms** — shorthand `(params) => void` or full `{ handler, query?, context? }`; inline objects/handlers are fine — proxies call the latest handler; only event-name, `query` (shallow) or `context` changes rebind. ECharts holds the proxy, so `instance.off(name, handler)` cannot remove these listeners — drop the key from `onEvents` instead. A `zr:` prefix (`"zr:click"`) binds on the zrender instance — use it for clicks on blank canvas
- **Chart linkage** — same `group` string syncs tooltips/highlights across charts
- **Lazy init is a one-shot latch** — `lazyInit` / `useLazyInit` forward `root`, `rootMargin`, `threshold` and `scrollMargin` to the `IntersectionObserver`; once visible, the chart stays initialized, and turning `lazyInit` on after an eager init keeps the chart. Invalid observer settings log via `console.error` (not `onError`) and fall back to eager init
- **`<Activity mode="hidden">` (and a re-suspending `<Suspense>`) keeps the chart** — the ECharts instance (zoom, legend selection, appended data) survives hide → show; `instance` is `undefined` while hidden. It is disposed on a real unmount
- **Server rendering needs sizes and registration** — `<EChart ssr={{ width, height }}>` and `EChartStatic` render at a fixed pixel size (no layout on the server), and ECharts modules including `SVGRenderer` must be registered where the server code runs
- **`onError` routing** — receives handled effect-operation and imperative API failures; without it, effect failures log via `console.error` and imperative methods rethrow. `off()` errors during dynamic event rebinding surface directly

For usage examples and full API details, see `README.md` in this package.
