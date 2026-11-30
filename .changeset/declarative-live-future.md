---
"react-use-echarts": major
---

v4: declarative option updates, live theme switching, a slimmer hook, and server rendering.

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
