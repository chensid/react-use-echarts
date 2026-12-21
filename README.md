# react-use-echarts

> [中文](./README-zh_CN.md) | [English](./README.md)

[![NPM version](https://img.shields.io/npm/v/react-use-echarts.svg)](https://www.npmjs.com/package/react-use-echarts)
[![NPM downloads](https://img.shields.io/npm/dm/react-use-echarts.svg)](https://www.npmjs.com/package/react-use-echarts)
[![CI](https://github.com/chensid/react-use-echarts/actions/workflows/ci.yml/badge.svg)](https://github.com/chensid/react-use-echarts/actions/workflows/ci.yml)
[![codecov](https://codecov.io/gh/chensid/react-use-echarts/graph/badge.svg)](https://codecov.io/gh/chensid/react-use-echarts)
[![GitHub license](https://img.shields.io/github/license/chensid/react-use-echarts.svg)](https://github.com/chensid/react-use-echarts/blob/main/LICENSE.txt)
[![minzipped size](https://img.shields.io/bundlephobia/minzip/react-use-echarts?label=minzipped)](https://bundlephobia.com/package/react-use-echarts)

React hooks & component for Apache ECharts — TypeScript, declarative updates, live themes, auto-resize, lazy init, SSR.

**[📊 Live demo & interactive playground →](https://chensid.github.io/react-use-echarts/)**

[![react-use-echarts — the minimal hook for Apache ECharts](https://raw.githubusercontent.com/chensid/react-use-echarts/main/.github/assets/hero.webp)](https://chensid.github.io/react-use-echarts/)

## Features

- **Hook + Component** — use `useEcharts` hook or the declarative `<EChart />` component
- **Truly declarative `option`** — the chart shows exactly the option you pass: a series or component you drop is removed, without `notMerge` and without losing zoom when nothing was removed
- **TypeScript first** — option types narrow to the ECharts modules you register, per call or project-wide
- **Zero dependencies** — no runtime deps beyond peer deps
- **Auto-resize** — handles container resizing via ResizeObserver, per frame or throttled
- **Live themes** — light, dark, macarons or any custom theme, switched on the live instance; `theme="auto"` follows the system color scheme
- **App-wide defaults** — `<EChartsProvider>` sets theme, renderer, loading style and error reporting once
- **React content in the chart** — render the tooltip and the toolbox data view with React components
- **Chart linkage** — connect multiple charts for synchronized interactions
- **Lazy initialization** — defer chart init until element enters viewport
- **Keeps state under `<Activity>`** — a hidden tab keeps its instance, zoom and selection
- **Server rendering** — static SVG from a Server Component, or an SSR placeholder the live chart takes over
- **StrictMode safe** — instance cache with reference counting handles double mount/unmount

## Why react-use-echarts?

A modern, hook-first wrapper for teams on **React 19 + ECharts 6**. ECharts stays the single source of truth — you pass `EChartsOption` straight through, with no abstraction layer to re-learn.

|               | react-use-echarts                                         | echarts-for-react                                            |
| ------------- | --------------------------------------------------------- | ------------------------------------------------------------ |
| API           | `useEcharts` hook **and** `<EChart />` component          | Component only                                               |
| Built for     | React 19 — callback ref, StrictMode-safe, `<Activity>`    | React 16–18 era                                              |
| Updates       | Removes what left `option`; merges otherwise              | Merge, or `notMerge` for everything                          |
| Theme change  | Switched on the live instance                             | Disposes and recreates the chart                             |
| Auto-resize   | `ResizeObserver` + RAF, on by default                     | ✓                                                            |
| Lazy init     | Built-in `lazyInit` (IntersectionObserver)                | Manual                                                       |
| Chart linkage | Built-in `group` prop                                     | Manual `echarts.connect`                                     |
| Error routing | `onError` for handled chart operations and imperative API | Manual try/catch                                             |
| Format & deps | ESM-only, tree-shakeable, zero runtime deps               | CJS + ESM, 2 runtime deps (`size-sensor`, `fast-deep-equal`) |

Already using `echarts-for-react`? Most props map 1:1 — see [Migrating from echarts-for-react](#migrating-from-echarts-for-react).

## Requirements

- React 19.2+ (`react` + `react-dom`)
- ECharts 6.x
- Interactive charts run in the browser; the server can render static SVG (see [Server Rendering](#server-rendering))
- ESM-only since 1.3.0 — every modern bundler (Vite, Next.js, webpack 5+, Rspack, Parcel, Turbopack) and Node 22.12+ (`require(ESM)`) consume it natively; if you still depend on CJS-only tooling, pin to `1.2.x`
- No Node.js version requirement of its own — only your bundler's (and, for server rendering, your framework's) Node.js support applies (the Node.js range in this repo's `devEngines` is for [contributing](./CONTRIBUTING.md))

> **Dev-only warnings** ship in a separate build under the `development` export condition; the `default` condition resolves the production build, and neither needs a `process` global. Vite, webpack, Rspack, Next.js (webpack and Turbopack) and Vitest pick the development build automatically in dev; esbuild, Bun and Parcel's defaults resolve the production build, so add the `development` condition there to get the warnings. Consumer tests in a Node environment (`NODE_ENV=test`) stay quiet, while Vitest browser mode shows the warnings.

## Installation

```bash
npm install react-use-echarts echarts
```

## Register ECharts modules

`react-use-echarts` does not auto-register any ECharts chart, component, renderer or feature (since v2.1): the default entry imports only `echarts/core`, so each app decides what ends up in its bundle. Register **before the first `useEcharts()` render**, usually once at your application entry:

```ts
// Registers everything ECharts ships with (~370 KB gzip with ECharts 6.1;
// exact size varies by ECharts version and bundler).
import { registerEchartsFull } from "react-use-echarts/preset-full";
registerEchartsFull();
```

### Tree-shaking

For production builds, register only what you render (recommended) — bundlers tree-shake the rest of ECharts away:

```ts
import * as echarts from "echarts/core";
import { LineChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
echarts.use([LineChart, GridComponent, TooltipComponent, CanvasRenderer]);
```

See [`examples/features/SelectiveRegistrationChart.tsx`](./examples/features/SelectiveRegistrationChart.tsx) for a runnable demo.

If your app already imports the full `"echarts"` entry, ECharts performs its built-in registrations and you do not need `registerEchartsFull()` as well.

ECharts maintains a single global registry, so `echarts.use([...])` and `registerEchartsFull()` compose freely — in any order, anywhere in your app, as long as they run before the first render.

## Quick Start

With ECharts modules registered (previous section), you're one component or one hook away from a chart.

### 1. Render a Chart

The simplest component path — no ref needed:

```tsx
import { EChart } from "react-use-echarts";

function MyChart() {
  return (
    <EChart
      style={{ width: "100%", height: 400 }}
      option={{
        xAxis: { type: "category", data: ["Mon", "Tue", "Wed", "Thu", "Fri"] },
        yAxis: { type: "value" },
        series: [{ data: [150, 230, 224, 218, 135], type: "line" }],
      }}
    />
  );
}
```

Pass `ref` to access the [imperative API](#returns).

### 2. Use the Hook Directly

For full control, use the hook directly. It returns a callback `ref` to attach to your container, the reactive `instance` and a small [imperative API](#returns):

```tsx
import { useEcharts } from "react-use-echarts";

function MyChart() {
  const { ref, instance, setOption, resize } = useEcharts({
    option: {
      xAxis: { type: "category", data: ["Mon", "Tue", "Wed", "Thu", "Fri"] },
      yAxis: { type: "value" },
      series: [{ data: [150, 230, 224, 218, 135], type: "line" }],
    },
  });
  return <div ref={ref} style={{ width: "100%", height: "400px" }} />;
}
```

## Recipes

### Updating the Option

`option` is declarative: after every update the chart shows exactly the option you passed. ECharts' `setOption` merges by default, and a merge cannot take anything away — a series you dropped from the array stays on the chart. The hook compares the _structure_ of the new option with the previous one and picks the cheapest update that still removes what you removed:

| What changed                                                                              | How it is applied                                     |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Values only, or things were added                                                         | Plain merge — transitions and zoom / selection kept   |
| A component array lost items, or a component is gone                                      | `replaceMerge` for those component types              |
| Anything a merge can't express (a top-level setting was removed, an `id`'d item moved, …) | `notMerge` — the chart is rebuilt from the new option |

```tsx
// Dropping the second series removes it. No setOptionOpts needed.
<EChart option={{ xAxis, yAxis, series: showBoth ? [a, b] : [a] }} />
```

- Only the option's shape is inspected (keys, array lengths, component `id` / `name`), never its data, so the cost does not grow with the size of `series.data`.
- Series without an `id` are matched by position: when the array shrinks they are replaced as a group, and the rest of the chart (zoom, legend selection) is kept. Series with an `id` are matched by id and keep their own state when others are removed from the end — but ECharts also keeps them at their old index, so removing one from the middle, or reordering them, rebuilds the chart.
- With `media` rules or timeline `options` in the option, every removal rebuilds the chart: ECharts would apply `replaceMerge` to each rule's option as well, and a rule that lists no series would then remove them all. So does anything that changes which of them applies — a `media` query, the number of rules or of timeline `options`, the timeline's `currentIndex` — because a merge would leave the previously applied one's content on the chart. (A timeline the user moves is ECharts' own state: it merges the options into each other as it always has, so give them the same set of components. To drive the timeline from the option, mirror `timelinechanged` into `currentIndex`.)
- A hole in a component array (`series: [, b]`, or a `null` item) is closed up by ECharts when the chart is created, so an update in which an existing position switches between a component and a hole rebuilds the chart — otherwise `seriesIndex` would point at different series than on a new chart with the same option. (A hole among newly appended items, `[a]` → `[a, , b]`, is a plain merge.) Prefer filtering the array to leaving holes.
- An option that drives `graphic` elements through `$action` is never rebuilt (the action targets the elements that already exist), so removals go through `replaceMerge` only. What needs a rebuild is left as it was for the time being — a key removed from an `id`'d item or from a top-level setting, the gap an `id`'d series leaves when it is removed from the middle (the ones after it keep their index, and a series added meanwhile takes the gap), any removal next to `media` rules or timeline `options` — and is done by the first option that no longer uses `$action`.
- To drive merging yourself, set `notMerge` or `replaceMerge` in `setOptionOpts` — an explicit value there turns the planning off and is passed to ECharts as is.
- After an imperative `setOption` or `appendData`, the hook no longer knows what the chart holds, so the next `option` change replaces it (`notMerge`).

### Themes

`"light"` and `"dark"` work out of the box — `"dark"` is the theme ECharts 6 ships with, `"light"` is ECharts' default theme. `"macarons"` needs a one-time registration at app startup:

```tsx
// No registration needed
useEcharts({ option, theme: "dark" });

// Follows the system color scheme (prefers-color-scheme), live
useEcharts({ option, theme: "auto" });

// macarons ships as preset JSON in a separate entry
import { registerBuiltinThemes } from "react-use-echarts/themes/registry";
registerBuiltinThemes();
useEcharts({ option, theme: "macarons" });

// Any string registered via echarts.registerTheme
useEcharts({ option, theme: "vintage" });

// Custom theme object (useMemo avoids repeated content-key serialization)
const customTheme = useMemo(() => ({ color: ["#fc8452", "#9a60b4", "#ea7ccc"] }), []);
useEcharts({ option, theme: customTheme });
```

Changing `theme` switches the live instance (ECharts' `setTheme`) instead of recreating it: `instance` stays the same object, and events, loading state and group membership are untouched. The chart is redrawn from the current `option`, so — like `notMerge` — imperative and interaction state (zoom, legend selection, appended data) is reset.

> Note: theme names registered directly via `echarts.registerTheme()` (like `"vintage"` above) work, but the library cannot see that registration, so they trigger a one-time dev-only warning. Prefer `registerCustomTheme(name, config)` from `react-use-echarts`, which silences it. If a third-party package registers the theme for you, the warning is safe to ignore as long as registration happens before the chart mounts.

### App-wide Defaults

`<EChartsProvider>` supplies defaults to every `useEcharts` / `<EChart>` below it — `theme`, `renderer`, `lazyInit`, `setOptionOpts`, `loadingOption`, `autoResize`, `initOpts`, `followDevicePixelRatio` and `onError`:

```tsx
import { EChartsProvider } from "react-use-echarts";

<EChartsProvider theme="auto" renderer="svg" loadingOption={{ text: "Loading…" }} onError={report}>
  <Dashboard />
</EChartsProvider>;
```

A chart's own option wins whenever it is not `undefined` (whole values — `initOpts` and `setOptionOpts` are not merged). `loadingOption` is the exception: the chart's keys are merged over the provider's. Providers nest, and an inner one only overrides what it sets.

### Typed Options

`option` defaults to the full `EChartsOption`. If you [register modules selectively](#tree-shaking), narrow the type to match, so an option that needs an unregistered chart is a type error instead of a blank chart:

```ts
import type { ComposeOption } from "echarts/core";
import type { LineSeriesOption } from "echarts/charts";
import type { GridComponentOption, TooltipComponentOption } from "echarts/components";

type AppOption = ComposeOption<LineSeriesOption | GridComponentOption | TooltipComponentOption>;

// Project-wide: every useEcharts / <EChart> call is checked against it
declare module "react-use-echarts" {
  interface Register {
    option: AppOption;
  }
}

// …or per call
const { setOption } = useEcharts<AppOption>({ option });
<EChart<AppOption> option={option} />;
```

The type argument also types the imperative `setOption`. `react-use-echarts/server` is a separate entry with its own `Register` (the server may register a different set of modules): narrow `<EChartStatic>` with `declare module "react-use-echarts/server"`, or with a type argument.

### Event Handling

Supports shorthand (function) and full config (object with query/context). Known echarts events have their `params` type auto-inferred from `EChartsEventPayloadMap` — no manual cast needed. Typed events: the mouse events, `selectchanged`, `highlight` / `downplay`, `axisbreakchanged`, the `legend*` events, `datazoom` (range inline, or batched under `batch` for inside zoom), `timelinechanged` / `timelineplaychanged`, `rendered` and `finished`.

```tsx
useEcharts({
  option,
  onEvents: {
    // `params` is auto-typed as `ECElementEvent`
    click: (params) => console.log("clicked", params.data),
    mouseover: {
      handler: (params) => console.log("hovered", params.value),
      query: "series",
    },
    // `params` is auto-typed as `SelectChangedEvent`
    selectchanged: (params) => console.log("selection changed", params),
  },
});
```

Prefix an event name with `zr:` to listen on the underlying zrender instance — the way to catch clicks on blank canvas, which never reach ECharts' own `click`. The handler of a pointer event receives zrender's event (`offsetX` / `offsetY`, and `target` when a shape was hit); `zr:rendered` receives `{ elapsedTime }` and `zr:globalout` `{ type, event }` (see `ZREventPayloadMap`):

```tsx
useEcharts({
  option,
  onEvents: {
    "zr:click": (event) => {
      if (!event.target) console.log("blank area", event.offsetX, event.offsetY);
    },
  },
});
```

Custom event names (e.g. registered via `echarts.registerAction()`) fall through to the open index signature with a loose `params` type. To get a typed payload for your own events, augment `EChartsEventPayloadMap`:

```ts
declare module "react-use-echarts" {
  interface EChartsEventPayloadMap {
    "my-custom-action": { foo: number; bar: string };
  }
}
```

### Loading State

```tsx
const [loading, setLoading] = useState(true);

useEcharts({
  option,
  showLoading: loading,
  loadingOption: { text: "Loading..." },
});
```

### React Tooltips and Data Views

ECharts lets `tooltip.formatter` and the toolbox's `dataView.optionToContent` return a DOM node. The hooks in `react-use-echarts/portal` hand it one and render your React tree into it through a portal, so the content keeps context, state and event handlers:

```tsx
import { useChartTooltip } from "react-use-echarts/portal";

function SalesChart({ series }) {
  const tooltip = useChartTooltip((params) => <SalesTooltip items={params} />);
  const option = useMemo(
    () => ({ tooltip: { trigger: "axis", formatter: tooltip.formatter }, xAxis, yAxis, series }),
    [tooltip.formatter, series],
  );
  return (
    <>
      <EChart option={option} />
      {tooltip.portal}
    </>
  );
}
```

- `formatter` is stable for the hook's lifetime; `portal` renders no DOM of its own — put it anywhere in the same component.
- Only the tooltip content re-renders as the pointer moves, not the component that owns the chart.
- HTML tooltips only (the default `renderMode`). Set `tooltip.enterable: true` to interact with the content. One hook serves one chart.
- `useChartDataView((option) => <Table option={option} />)` returns `{ optionToContent, portal }` for `toolbox.feature.dataView` the same way.
- Both callbacks have the signature ECharts declares, so they are assignable to the option as they are. A type argument narrows what `render` receives — `useChartTooltip<CallbackDataParams[]>(…)` for an axis tooltip, `useChartDataView<MyOption>(…)`.

### Chart Linkage

Assign the same `group` ID — tooltips, highlights, and other interactions will sync:

```tsx
const { ref: chart1Ref } = useEcharts({ option: option1, group: "dashboard" });
const { ref: chart2Ref } = useEcharts({ option: option2, group: "dashboard" });

return (
  <>
    <div ref={chart1Ref} style={{ height: 400 }} />
    <div ref={chart2Ref} style={{ height: 400 }} />
  </>
);
```

### Lazy Initialization

Defer chart init until the element scrolls into view:

```tsx
useEcharts({ option, lazyInit: true });

// Custom IntersectionObserver options
useEcharts({
  option,
  lazyInit: { rootMargin: "200px", threshold: 0.5 },
});
```

- **Defaults** — omitted observer settings default to `root: null`, `rootMargin: "50px"` and `threshold: 0`: the chart initializes as soon as any part of its container comes within 50px of the viewport. A `threshold` above `0` asks for that share of the container to be visible, which a container much larger than the viewport (or than the scroll area it sits in) can never reach — the chart then never initializes. The standalone `useLazyInit(options)` export uses the same defaults and returns its own `{ ref, isInView }` callback-ref pair.
- **Supported settings** — the option type is `IntersectionObserverInit`; `root`, `rootMargin`, `threshold` and `scrollMargin` reach the observer (browsers without `scrollMargin` ignore it).
- **One-shot latch** — "lazy" means "defer until first visible", not "track visibility". Once the element has intersected, the chart stays initialized for the hook's lifetime: replacing the container DOM node or toggling `lazyInit` off and back on does not re-arm observation, and switching `lazyInit` on after an eager init keeps the chart alive (like `<img loading>` changing to `"lazy"` after load). To start deferring again, remount the component.
- **Invalid settings never break the chart** — an out-of-range `threshold`, a unit-less `rootMargin`, or a `root` that is neither an `Element` nor a `Document` makes the `IntersectionObserver` constructor throw, so the hook logs via `console.error` (not `onError`) and degrades to eager init.

### Auto-resize

On by default: a `ResizeObserver` resizes the chart when its container changes size, at most once per animation frame, and a background tab catches up when it returns to the foreground. A report that leaves the chart's size as it is does nothing, so the entry animation is not cut short by the observer's first report. Pass an object to tune it:

```tsx
useEcharts({
  option,
  autoResize: {
    throttle: 200, // at most one (trailing) resize per 200 ms
    onResize: () => console.log("chart resized"),
  },
});
```

A canvas chart is drawn for the `devicePixelRatio` it was created with. `followDevicePixelRatio: true` recreates it at the new ratio when the ratio changes (the window moved to another display, or the page was zoomed) so it stays sharp — at the cost of the instance's interaction state, which is why it is opt-in.

### Keep-alive with `<Activity>`

Inside React's `<Activity mode="hidden">` the chart keeps its ECharts instance: zoom range, legend selection, appended data and animation state are all still there when the subtree is shown again, and nothing is re-initialized. Prop changes made while hidden are applied on show. The instance is disposed when the chart really unmounts — including when a hidden boundary is removed.

```tsx
<Activity mode={tab === "sales" ? "visible" : "hidden"}>
  <EChart option={salesOption} />
</Activity>
```

While hidden, `instance` is `undefined` and event listeners are unbound, like any effect React disconnects.

The same holds for a `<Suspense>` boundary that suspends again after it was shown: React hides its content behind the fallback, and the chart comes back with the same instance.

### Server Rendering

Two ways to get a chart into server HTML, both using ECharts' server-side SVG mode (no DOM, no canvas).

**Static SVG, no client JavaScript** — `react-use-echarts/server` has no `"use client"` directive, so `<EChartStatic>` works in a React Server Component:

```tsx
// app/page.tsx (Server Component)
import { EChartStatic, registerEchartsFull } from "react-use-echarts/server";

registerEchartsFull(); // or echarts.use([SVGRenderer, …]) selectively

export default function Page() {
  return <EChartStatic option={option} width={600} height={400} />;
}
```

The same entry exports `renderChartToSVGString(option, { width, height, theme?, locale?, useViewBox? })` for route handlers, emails and build scripts.

**Interactive chart, visible before hydration** — `<EChart ssr>` renders the chart as SVG on the server, hydrates without a mismatch, and replaces the placeholder with the live chart when it initializes (with `lazyInit`, when it scrolls into view):

```tsx
"use client";
import { EChart } from "react-use-echarts";
import { registerEchartsFull } from "react-use-echarts/preset-full";

registerEchartsFull(); // runs on the server too: the SVG renderer must be registered there

export function MyChart() {
  return (
    <EChart option={option} ssr={{ width: 600, height: 400 }} style={{ width: 600, height: 400 }} />
  );
}
```

The server has no layout, so `ssr` takes the pixel size to render at; `theme="auto"` renders the default theme there. Without `ssr`, the server renders an empty container, as before.

### Use with Next.js (App Router)

The default package entry, `portal`, `preset-full`, and `themes/registry` are marked
with `"use client"`, so importing them inside any React Server Component file
does **not** bundle ECharts into the server payload. Wrap the chart in your own
client component and import it from any Server Component:

```tsx
// app/components/MyChart.tsx
"use client";
import { EChart } from "react-use-echarts";
import { registerEchartsFull } from "react-use-echarts/preset-full";

registerEchartsFull();

export function MyChart() {
  return (
    <EChart
      style={{ height: 400 }}
      option={{
        xAxis: { type: "category", data: ["A", "B", "C"] },
        yAxis: { type: "value" },
        series: [{ type: "line", data: [1, 2, 3] }],
      }}
    />
  );
}
```

Add `ssr={{ width, height }}` to have the chart in the initial HTML, or use `<EChartStatic>` from `react-use-echarts/server` directly in a Server Component when it needs no interactivity (see [Server Rendering](#server-rendering)).

> **Pages Router only:** if you need to load the chart inside `getServerSideProps` /
> `getStaticProps` pages and force client-only rendering, use
> `dynamic(() => import("./components/MyChart").then((m) => m.MyChart), { ssr: false })`.
> In the **App Router**, `next/dynamic` with `ssr: false` is disallowed inside
> Server Components — the `"use client"` directive already does the right thing.

## Gotchas

- **Container needs explicit size** — the chart won't render in a zero-height div; give the container `height` (and `width` if not 100%). `<EChart />` defaults to `{ width: "100%", height: "100%" }`, so without a `height` of its own the parent needs an explicit one.
- **Forgetting to register ECharts modules** — usually shows up as `Renderer 'undefined' is not imported` or a chart that silently never paints; see [Register ECharts modules](#register-echarts-modules). In dev, the library also prints a one-time hint pointing you here when init throws because nothing is registered.
- **Inline `onEvents` is fine** — each event name is bound once to a proxy that calls the handler from the latest render, so new handler references never rebind and never see stale props. Only adding/removing an event name, changing a `query` (compared shallowly), or changing a `context` reference rebinds. Because ECharts holds the proxy rather than your function, `instance.off(name, yourHandler)` does not remove a listener bound through `onEvents` — remove the entry from `onEvents` instead.
- **Don't share one DOM element across multiple `useEcharts` hooks** — the instance cache reuses a single ECharts instance and emits a dev warning; updates from different hooks will overwrite each other.
- **`option` updates are reference-driven** — every new `option` reference calls `setOption`, while in-place mutation of the same object is not observed. Memoize expensive options when parent renders are frequent, and replace the wrapper object when chart data changes. How the new option is applied is described in [Updating the Option](#updating-the-option).
- **`initOpts`, custom `theme` objects and `setOptionOpts` are keyed by `JSON.stringify` output** — separately allocated objects that produce the same string count as unchanged, so inline objects are fine; property order affects the string, so the same fields in a different insertion order count as changed. A changed `initOpts` or `renderer` recreates the instance; a changed `theme` switches it on the live instance; a changed `setOptionOpts` re-applies the current `option`. Memoizing avoids repeated serialization. Never mutate these objects in place: the same reference is treated as unchanged.
- **Imperative updates last until the next real prop change** — whatever `setOption`, `clear` or `appendData` leave on the chart survives unrelated re-renders; the next new `option` reference or changed `setOptionOpts` value re-applies the declarative option, and a `theme` change redraws from it.
- **Everything else is on `instance`** — the hook returns only the calls it has to track. Reads and exports go through the reactive instance: `instance?.getDataURL()`, `instance?.getOption()`, `instance?.convertToPixel(…)`.

## API Reference

### `<EChart />` Props

Declarative component wrapping `useEcharts`. Accepts all hook options as props plus:

| Prop        | Type                  | Default                             | Description                                                                                                                      |
| ----------- | --------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `style`     | `React.CSSProperties` | `{ width: '100%', height: '100%' }` | Container style (merged with defaults)                                                                                           |
| `className` | `string`              | —                                   | Container CSS class                                                                                                              |
| `ref`       | `Ref<EChartHandle>`   | —                                   | Exposes the imperative API as `EChartHandle` (`Omit<UseEchartsReturn, 'ref'>` — the container ref is owned by `<EChart>` itself) |
| `ssr`       | `{ width, height }`   | —                                   | Render the chart as SVG into the server HTML, at this pixel size (see [Server Rendering](#server-rendering))                     |

All other native `div` attributes are forwarded to the chart container, including `id`,
`role`, `aria-*`, `data-*`, `tabIndex`, and DOM event handlers. `children` and
`dangerouslySetInnerHTML` are excluded because ECharts owns the container contents;
`onError` remains the chart error handler.

### `useEcharts(options)`

#### Options

Every option except `option`, `group`, `showLoading` and `onEvents` can also be defaulted through [`<EChartsProvider>`](#app-wide-defaults).

| Option                   | Type                                  | Default    | Description                                                                                                                                                                                                                                                                      |
| ------------------------ | ------------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `option`                 | `EChartsOption`                       | (required) | ECharts configuration, applied [declaratively](#updating-the-option). Narrow the type with a type argument or `Register` (see [Typed Options](#typed-options))                                                                                                                   |
| `theme`                  | `string \| object`                    | —          | Any registered theme name, `"auto"` (system color scheme), or a custom theme object. Changes switch the live instance                                                                                                                                                            |
| `renderer`               | `'canvas' \| 'svg'`                   | `'canvas'` | Renderer type                                                                                                                                                                                                                                                                    |
| `lazyInit`               | `boolean \| IntersectionObserverInit` | `false`    | Lazy initialization via IntersectionObserver                                                                                                                                                                                                                                     |
| `group`                  | `string`                              | —          | Chart linkage group ID                                                                                                                                                                                                                                                           |
| `setOptionOpts`          | `SetOptionOpts`                       | —          | Default options for `setOption` calls, compared by value. Setting `notMerge` or `replaceMerge` here turns the automatic update planning off                                                                                                                                      |
| `showLoading`            | `boolean`                             | `false`    | Show loading indicator                                                                                                                                                                                                                                                           |
| `loadingOption`          | `LoadingOption`                       | —          | Loading indicator configuration                                                                                                                                                                                                                                                  |
| `onEvents`               | `EChartsEvents`                       | —          | Event handlers (`fn` or `{ handler, query?, context? }`); `zr:`-prefixed names bind on the zrender instance                                                                                                                                                                      |
| `autoResize`             | `boolean \| AutoResizeOptions`        | `true`     | Auto-resize via ResizeObserver; `{ throttle?, onResize? }` to tune it                                                                                                                                                                                                            |
| `initOpts`               | `EChartsInitOpts`                     | —          | Passed to `echarts.init()` (devicePixelRatio, locale, width, etc.)                                                                                                                                                                                                               |
| `followDevicePixelRatio` | `boolean`                             | `false`    | Recreate a canvas chart when `window.devicePixelRatio` changes (see [Auto-resize](#auto-resize))                                                                                                                                                                                 |
| `onError`                | `(error: unknown) => void`            | —          | Receives failures from `init`, `setOption`, theme switch, event binding, loading, resize, group linkage and imperative calls. Without it, effect failures log via `console.error` and imperative methods rethrow. `off()` errors during dynamic event rebinding surface directly |

#### Returns

> Prefer the declarative props (`option`, `theme`, `showLoading`, …) over imperative methods. The hook returns only the calls it has to see — the ones that change what the chart shows or that it routes errors for. Everything else ECharts offers (image export, coordinate conversion, `getOption`, …) is on `instance`.
> The methods are no-ops when the instance is not yet initialized. When the instance throws, `onError` receives the error; without `onError` the error is rethrown.

The returned object is **referentially stable**: its identity changes only when the live `instance` or the container element changes (init, dispose, container swap), never on an unrelated re-render. You can pass it straight into a dependency array.

| Property         | Type                                                                                 | Description                                                                                                                                              |
| ---------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ref`            | `RefCallback<HTMLDivElement>`                                                        | Callback ref to attach to the chart container. Compose with your own ref via [`mergeRefs`](#other-exports)                                               |
| `instance`       | `ECharts \| undefined`                                                               | Reactive — defined after init, `undefined` before init and after dispose. Subscribe via `useEffect([instance])` to run side effects on the live instance |
| `setOption`      | `(option: EChartsOption, opts?: SetOptionOpts) => void`                              | Update chart configuration (merged with `setOptionOpts`)                                                                                                 |
| `dispatchAction` | `(payload: Payload, opt?: boolean \| { silent?: boolean; flush?: boolean }) => void` | Dispatch an ECharts action (`highlight`, `downplay`, `showTip`, etc.)                                                                                    |
| `clear`          | `() => void`                                                                         | Clear current chart content                                                                                                                              |
| `resize`         | `(opts?: ResizeOpts) => void`                                                        | Manually trigger chart resize. `ResizeOpts` accepts `width`/`height`/`animation`/`silent`                                                                |
| `appendData`     | `(params: Parameters<ECharts["appendData"]>[0]) => void`                             | Append data to a series (streaming)                                                                                                                      |

```tsx
const { ref, instance } = useEcharts({ option });

const download = () => {
  const url = instance?.getDataURL({ type: "png", pixelRatio: 2 });
  // …
};
```

### Other Exports

```tsx
import { EChartsProvider } from "react-use-echarts"; // app-wide defaults (see App-wide Defaults)
import { useLazyInit } from "react-use-echarts"; // standalone lazy init hook -> { ref, isInView }
import { mergeRefs } from "react-use-echarts"; // compose multiple refs into one callback ref
import { isBuiltinTheme, isKnownTheme, registerCustomTheme } from "react-use-echarts"; // theme utils (no JSON)
import { registerBuiltinThemes } from "react-use-echarts/themes/registry"; // macarons theme JSON (~7KB)
import { registerEchartsFull } from "react-use-echarts/preset-full"; // one-line full-set registrar (see Register ECharts modules)
import { useChartTooltip, useChartDataView } from "react-use-echarts/portal"; // React content in tooltip / data view
import { EChartStatic, renderChartToSVGString } from "react-use-echarts/server"; // static SVG, no "use client"

// All exported types: UseEchartsOptions, UseEchartsReturn, UseLazyInitReturn,
// EChartProps, EChartHandle, EChartsProviderProps, EChartsDefaults, EChartSSROptions,
// AutoResizeOptions, Register, RegisteredOption, EChartsEvents, EChartsEventConfig,
// EChartsEventHandler, EChartsEventPayloadMap, ZREventPayloadMap, EChartsInitOpts,
// BuiltinTheme, LoadingOption, Payload.
// EChartsOption, SetOptionOpts and ResizeOpts are re-exported from "echarts" for convenience.
```

`mergeRefs` fans the node out to every input — `RefObject`, legacy callback ref, or React 19 callback ref with cleanup — and isolates each invocation so a throwing 3rd-party ref can't strand the chart:

```tsx
const myRef = useRef<HTMLDivElement>(null);
const { ref } = useEcharts({ option });
return <div ref={mergeRefs(ref, myRef)} style={{ height: 400 }} />;
```

## Migrating from `echarts-for-react`

Most props map 1:1: `option`, `showLoading`, `loadingOption`, `className` and `autoResize` (3.0.3+) are identical. The rest:

| `echarts-for-react`       | `react-use-echarts`                       | Notes                                                                                                                                                                           |
| ------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `theme`                   | `theme`                                   | Same; `"macarons"` needs `registerBuiltinThemes()` first (see [Themes](#themes))                                                                                                |
| `notMerge` / `lazyUpdate` | `setOptionOpts: { notMerge, lazyUpdate }` | Usually not needed: removed series/components are [removed automatically](#updating-the-option). Set them to take over                                                          |
| `onEvents`                | `onEvents`                                | Same shape; also accepts `{ handler, query?, context? }` for query/context binding                                                                                              |
| `onChartReady`            | `useEcharts` + the reactive `instance`    | See the effect example below                                                                                                                                                    |
| `opts.renderer`           | `renderer: 'canvas' \| 'svg'`             | Promoted to a top-level option                                                                                                                                                  |
| `opts` (rest)             | `initOpts`                                | Same shape except `renderer` (the row above); for server rendering see [Server Rendering](#server-rendering)                                                                    |
| `style`                   | `style`                                   | `<EChart />` defaults to `{ width: '100%', height: '100%' }` so the parent needs size                                                                                           |
| `shouldSetOption`         | Gate the `option` prop yourself           | A new `option` reference triggers `setOption`; for custom predicates (deep comparison, throttling, app-state gating), memoize or skip the `option` prop in the parent component |

`lazyInit`, `group`, `onError`, `<EChartsProvider>`, `ssr` and the `portal` hooks are new, with no `echarts-for-react` counterpart.

Side-by-side example:

```tsx
// echarts-for-react
<ReactECharts
  option={option}
  theme="dark"
  notMerge
  lazyUpdate
  opts={{ renderer: "svg", devicePixelRatio: 2 }}
  onEvents={{ click: handleClick }}
  showLoading={loading}
  onChartReady={(instance) => instanceRef.current = instance}
/>

// react-use-echarts
<EChart
  ref={chartRef}
  option={option}
  theme="dark"
  setOptionOpts={{ lazyUpdate: true }}
  renderer="svg"
  initOpts={{ devicePixelRatio: 2 }}
  onEvents={{ click: handleClick }}
  showLoading={loading}
/>
// chartRef.current?.instance is available for imperative reads only;
// an object ref does not notify the parent when the instance changes.
```

For an `onChartReady`-style reactive notification, use the hook's `instance` field, which re-renders when init/dispose completes, and subscribe with an effect:

```tsx
const { ref, instance } = useEcharts({ option });

useEffect(() => {
  if (instance) onChartReady(instance);
}, [instance, onChartReady]);

return <div ref={ref} style={{ height: 400 }} />;
```

## Migrating from v3

v4 makes `option` declarative, stops recreating the chart on theme changes, and trims the hook's return value to what it has to track.

| v3                                                                         | v4                                                 | Notes                                                                                                                                                                 |
| -------------------------------------------------------------------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `option` updates always merged                                             | Removed series / components / settings are removed | See [Updating the Option](#updating-the-option). To keep plain merging, pass `setOptionOpts={{ notMerge: false }}`                                                    |
| `setOptionOpts={{ notMerge: true }}` / `replaceMerge` to remove things     | Drop it                                            | Still honored when set — it turns the automatic planning off                                                                                                          |
| A `theme` change disposed and recreated the instance                       | The live instance switches theme                   | `instance` keeps its identity, so `useEffect([instance])` no longer re-runs on theme changes                                                                          |
| `getOption`, `getWidth`, `getHeight`, `getDom`, `isDisposed` on the return | `instance?.getOption()` …                          | The wrappers are gone; call the instance                                                                                                                              |
| `getDataURL`, `getConnectedDataURL`, `renderToSVGString`, `getSvgDataURL`  | `instance?.getDataURL()` …                         | On ECharts 6.1.0 pass an argument to `getConnectedDataURL({})` — the wrapper used to add it                                                                           |
| `convertToPixel`, `convertToLayout`, `convertFromPixel`, `containPixel`    | `instance?.convertToPixel(…)` …                    | The `ChartFinder`, `ChartLayout` and `ChartScaleValue` types are removed with them                                                                                    |
| `autoResize: boolean`                                                      | `boolean \| { throttle?, onResize? }`              | Unchanged for booleans                                                                                                                                                |
| `useEcharts(options)` inferred nothing from `option`                       | `useEcharts<TOption>()` / `Register`               | Optional — the default is still `EChartsOption`                                                                                                                       |
| `theme="light"` passed ECharts the name `"light"`                          | `"light"` is the default theme                     | Same result unless you registered your own theme under the name `"light"` with `echarts.registerTheme` — register it through `registerCustomTheme` to keep using that |
| CSR only                                                                   | `<EChart ssr>` and `react-use-echarts/server`      | Opt-in; without `ssr` the server output is unchanged                                                                                                                  |

The `onEvents` shape, `lazyInit`, `group`, error routing and the `preset-full` / `themes/registry` subpaths are unchanged. Upgrading from v1 or v2? Follow the [v3 README](https://github.com/chensid/react-use-echarts/blob/v3.3.8/README.md#migrating-from-v2x) first.

## Contributing

We welcome all contributions. Please read the [contributing guidelines](CONTRIBUTING.md) first.

## Changelog

Detailed changes for each release are documented in the [release notes](https://github.com/chensid/react-use-echarts/releases).

## License

[MIT](./LICENSE.txt) © [Ethan](https://github.com/chensid)
