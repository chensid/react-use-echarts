# react-use-echarts

> [中文](./README-zh_CN.md) | [English](./README.md)

[![NPM version](https://img.shields.io/npm/v/react-use-echarts.svg)](https://www.npmjs.com/package/react-use-echarts)
[![NPM downloads](https://img.shields.io/npm/dm/react-use-echarts.svg)](https://www.npmjs.com/package/react-use-echarts)
[![CI](https://github.com/chensid/react-use-echarts/actions/workflows/ci.yml/badge.svg)](https://github.com/chensid/react-use-echarts/actions/workflows/ci.yml)
[![codecov](https://codecov.io/gh/chensid/react-use-echarts/graph/badge.svg)](https://codecov.io/gh/chensid/react-use-echarts)
[![GitHub license](https://img.shields.io/github/license/chensid/react-use-echarts.svg)](https://github.com/chensid/react-use-echarts/blob/main/LICENSE.txt)
[![minzipped size](https://img.shields.io/bundlephobia/minzip/react-use-echarts?label=minzipped)](https://bundlephobia.com/package/react-use-echarts)

React Hooks & 组件，用于 Apache ECharts — TypeScript、声明式更新、主题热切换、自动 resize、懒加载、SSR。

**[📊 在线 Demo 与交互式 Playground →](https://chensid.github.io/react-use-echarts/)**

[![react-use-echarts —— 面向 Apache ECharts 的极简 Hook](https://raw.githubusercontent.com/chensid/react-use-echarts/main/.github/assets/hero.webp)](https://chensid.github.io/react-use-echarts/)

## 特性

- **Hook + 组件** — 使用 `useEcharts` Hook 或声明式 `<EChart />` 组件
- **真正声明式的 `option`** — 图表呈现的就是你传入的 option：删掉的 series 或组件会被移除，无需 `notMerge`；没有删除任何内容时也不会丢失缩放状态
- **TypeScript 优先** — option 类型可收窄到你注册的 ECharts 模块，按调用或按项目声明
- **零依赖** — 除 peer 依赖外无运行时依赖
- **自动 resize** — 通过 ResizeObserver 自动处理容器尺寸变化，按帧或按间隔节流
- **主题热切换** — light、dark、macarons 或任意自定义主题，直接在现有实例上切换；`theme="auto"` 跟随系统配色
- **应用级默认值** — `<EChartsProvider>` 统一设置主题、渲染器、加载样式和错误上报
- **在图表里渲染 React** — 用 React 组件渲染 tooltip 和工具箱的数据视图
- **图表联动** — 连接多个图表实现同步交互
- **懒加载** — 图表进入视口时才初始化
- **`<Activity>` 下保留状态** — 被隐藏的标签页保留实例、缩放和选中状态
- **服务端渲染** — 在 Server Component 中输出静态 SVG，或输出 SSR 占位图并由客户端图表接管
- **StrictMode 安全** — 实例缓存基于引用计数，正确处理双重挂载/卸载

## 为什么选 react-use-echarts？

面向 **React 19 + ECharts 6** 团队的现代化、hook 优先封装。ECharts 仍是唯一事实来源 —— 你直接传 `EChartsOption`，没有需要重新学习的抽象层。

|             | react-use-echarts                                       | echarts-for-react                                             |
| ----------- | ------------------------------------------------------- | ------------------------------------------------------------- |
| API         | `useEcharts` Hook **和** `<EChart />` 组件              | 仅组件                                                        |
| 面向        | React 19 —— callback ref、StrictMode 安全、`<Activity>` | React 16–18 时代                                              |
| 更新        | 移除 `option` 中删掉的内容，其余情况合并                | 合并，或对所有内容使用 `notMerge`                             |
| 切换主题    | 在现有实例上切换                                        | 销毁并重建图表                                                |
| 自动 resize | `ResizeObserver` + RAF，默认开启                        | ✓                                                             |
| 懒加载      | 内置 `lazyInit`（IntersectionObserver）                 | 需手写                                                        |
| 图表联动    | 内置 `group` prop                                       | 手动 `echarts.connect`                                        |
| 错误路由    | `onError` 处理已包裹的图表操作和命令式 API 错误         | 手动 try/catch                                                |
| 格式与依赖  | ESM-only、可 tree-shake、零运行时依赖                   | CJS + ESM，2 个运行时依赖（`size-sensor`、`fast-deep-equal`） |

已在用 `echarts-for-react`？大多数 props 一一对应 —— 见 [从 echarts-for-react 迁移](#从-echarts-for-react-迁移)。

## 环境要求

- React 19.2+（`react` + `react-dom`）
- ECharts 6.x
- 可交互图表运行在浏览器中；服务端可输出静态 SVG（见[服务端渲染](#服务端渲染)）
- 1.3.0 起仅提供 ESM —— 所有现代打包工具（Vite、Next.js、webpack 5+、Rspack、Parcel、Turbopack）和 Node 22.12+（`require(ESM)`）均可直接消费；如仍依赖 CJS-only 工具链，请固定在 `1.2.x`
- 本包自身不限制 Node.js 版本 —— 只需满足你所用打包工具（以及服务端渲染时所用框架）对 Node.js 的要求（本仓库 `devEngines` 中的 Node.js 范围仅用于[参与开发](./CONTRIBUTING.md)）

> **dev 警告**放在 `development` 导出条件对应的独立构建中；`default` 条件解析到生产版，两份构建都不依赖全局 `process`。Vite、webpack、Rspack、Next.js（webpack 与 Turbopack）和 Vitest 在开发时会自动选用开发版；esbuild、Bun 和 Parcel 默认解析到生产版，如需 dev 警告请自行加上 `development` 条件。在 Node 环境运行的使用方测试（`NODE_ENV=test`）不会输出警告，Vitest 浏览器模式下则会输出。

## 安装

```bash
npm install react-use-echarts echarts
```

## 注册 ECharts 模块

`react-use-echarts` 不会自动注册任何图表/组件/渲染器/特性（自 v2.1 起）：默认入口只导入 `echarts/core`，由各应用自行决定打包哪些内容。请在**首次 `useEcharts()` 渲染之前**注册，通常在应用入口调用一次：

```ts
// 注册 ECharts 内置全套（ECharts 6.1 下约 370 KB gzip；
// 实际大小随 ECharts 版本和打包器而变化）
import { registerEchartsFull } from "react-use-echarts/preset-full";
registerEchartsFull();
```

### Tree-shaking

生产构建建议只注册实际渲染的模块，打包器会 tree-shake 掉其余 ECharts：

```ts
import * as echarts from "echarts/core";
import { LineChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
echarts.use([LineChart, GridComponent, TooltipComponent, CanvasRenderer]);
```

可运行示例参见 [`examples/features/SelectiveRegistrationChart.tsx`](./examples/features/SelectiveRegistrationChart.tsx)。

如果应用已经导入完整的 `"echarts"` 入口，ECharts 会执行内置注册，不需要再调用 `registerEchartsFull()`。

ECharts 维护单一全局 registry，`echarts.use([...])` 与 `registerEchartsFull()` 可自由组合，任意顺序，任意位置，只要在首次渲染之前完成即可。

## 快速开始

注册好 ECharts 模块（上一节）之后，一个组件或一个 Hook 就能渲染图表。

### 1. 渲染图表

最简单的组件用法 — 无需手动管理 ref：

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

通过 `ref` 可访问[命令式 API](#返回值)。

### 2. 直接使用 Hook

需要完全控制时，直接使用 Hook。它返回一个用于挂载到容器的 callback `ref`、响应式的 `instance`，以及一组精简的[命令式 API](#返回值)：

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

## 使用示例

### 更新 option

`option` 是声明式的：每次更新后，图表呈现的就是你传入的 option。ECharts 的 `setOption` 默认合并，而合并无法移除任何内容——从数组里删掉的 series 仍会留在图表上。Hook 会对比新旧 option 的**结构**，选择仍能移除被删内容的最小更新方式：

| 发生的变化                                                       | 应用方式                                  |
| ---------------------------------------------------------------- | ----------------------------------------- |
| 只有取值变化，或只新增了内容                                     | 普通合并 —— 保留过渡动画与缩放 / 选中状态 |
| 组件数组减少了项，或某个组件被删除                               | 对这些组件类型使用 `replaceMerge`         |
| 合并无法表达的变化（删除了某个顶层设置、带 `id` 的项位置变化等） | `notMerge` —— 按新 option 重建图表        |

```tsx
// 去掉第二个 series 即可将其移除，无需 setOptionOpts。
<EChart option={{ xAxis, yAxis, series: showBoth ? [a, b] : [a] }} />
```

- 只检查 option 的结构（键、数组长度、组件的 `id` / `name`），不遍历数据，开销不随 `series.data` 的大小增长。
- 没有 `id` 的 series 按位置匹配：数组变短时它们作为一组被替换，图表其余部分（缩放、图例选择）保持不变。带 `id` 的 series 按 id 匹配，从末尾删除其他项时它们保留各自的状态 —— 但 ECharts 也会让它们留在原来的索引上，因此从中间删除或调整顺序会重建图表。
- option 中带有 `media` 规则或 timeline 的 `options` 时，任何移除都会重建图表：ECharts 会把同一组 `replaceMerge` 也应用到每条规则的 option 上，没有列出 series 的规则会把 series 全部删掉。凡是会改变「哪一个生效」的变化也同样重建 —— `media` 的 query、规则数量、timeline `options` 的数量、timeline 的 `currentIndex` —— 因为合并会把之前生效的那一份内容留在图上。（用户拖动 timeline 属于 ECharts 自身的状态：它一直是把各个 option 相互合并，所以请让它们包含同一组组件。想用 option 控制 timeline，就把 `timelinechanged` 同步回 `currentIndex`。）
- 组件数组里的空位（`series: [, b]`，或值为 `null` 的项）在图表创建时会被 ECharts 收拢，所以更新时已有位置在组件与空位之间切换会重建图表 —— 否则 `seriesIndex` 指向的 series 会与用同一份 option 新建的图表不一致。（新追加部分里的空位，如 `[a]` → `[a, , b]`，仍是普通合并。）建议过滤数组，而不是留空位。
- 通过 `$action` 驱动 `graphic` 图元的 option 永远不会重建（action 针对的是已存在的图元），移除只走 `replaceMerge`。需要重建才能完成的变化会暂时保持原样 —— 从带 `id` 的项或顶层设置中删除某个键、从中间移除带 `id` 的 series 后留下的空缺（其后的 series 保持原索引，期间新增的 series 会填进这个空缺），以及与 `media` 规则 / timeline `options` 并存时的任何移除 —— 等到 option 不再使用 `$action` 时，由第一次更新补做。
- 想自行控制合并方式时，在 `setOptionOpts` 中设置 `notMerge` 或 `replaceMerge` —— 显式设置后自动规划关闭，原样传给 ECharts。
- 命令式调用 `setOption` 或 `appendData` 之后，Hook 不再知道图表上有什么，因此下一次 `option` 变化会整体替换（`notMerge`）。

### 主题

`"light"` 与 `"dark"` 开箱即用——`"dark"` 是 ECharts 6 自带主题，`"light"` 即 ECharts 的默认主题。`"macarons"` 需在应用入口注册一次：

```tsx
// 无需注册
useEcharts({ option, theme: "dark" });

// 实时跟随系统配色（prefers-color-scheme）
useEcharts({ option, theme: "auto" });

// macarons 以预设 JSON 形式放在独立入口
import { registerBuiltinThemes } from "react-use-echarts/themes/registry";
registerBuiltinThemes();
useEcharts({ option, theme: "macarons" });

// 任意通过 echarts.registerTheme 注册的主题
useEcharts({ option, theme: "vintage" });

// 自定义主题对象（useMemo 可避免重复生成内容 key）
const customTheme = useMemo(() => ({ color: ["#fc8452", "#9a60b4", "#ea7ccc"] }), []);
useEcharts({ option, theme: customTheme });
```

改变 `theme` 会在现有实例上切换主题（ECharts 的 `setTheme`），而不是重建实例：`instance` 仍是同一个对象，事件、loading 状态和联动分组都不受影响。图表会按当前的 `option` 重绘，因此与 `notMerge` 一样，命令式与交互状态（缩放、图例选择、追加的数据）会被重置。

> 注意：直接通过 `echarts.registerTheme()` 注册的主题名（如上面的 `"vintage"`）可以正常使用，但本库无法感知这类注册，dev 环境下会触发一次性的警告。推荐改用本库导出的 `registerCustomTheme(name, config)`，即可消除该警告。若由第三方包代为注册，只要注册发生在图表挂载之前，该警告可以安全忽略。

### 应用级默认值

`<EChartsProvider>` 为其下所有 `useEcharts` / `<EChart>` 提供默认值 —— `theme`、`renderer`、`lazyInit`、`setOptionOpts`、`loadingOption`、`autoResize`、`initOpts`、`followDevicePixelRatio` 和 `onError`：

```tsx
import { EChartsProvider } from "react-use-echarts";

<EChartsProvider theme="auto" renderer="svg" loadingOption={{ text: "加载中…" }} onError={report}>
  <Dashboard />
</EChartsProvider>;
```

图表自身的选项只要不是 `undefined` 就会覆盖默认值（整体覆盖 —— `initOpts` 和 `setOptionOpts` 不做合并）。`loadingOption` 例外：图表的字段会合并到 provider 的字段之上。provider 可以嵌套，内层只覆盖它自己设置的项。

### 类型化的 option

`option` 默认是完整的 `EChartsOption`。如果你[按需注册模块](#tree-shaking)，可以把类型收窄到与之匹配，这样用到未注册图表的 option 会成为类型错误，而不是一张空白图表：

```ts
import type { ComposeOption } from "echarts/core";
import type { LineSeriesOption } from "echarts/charts";
import type { GridComponentOption, TooltipComponentOption } from "echarts/components";

type AppOption = ComposeOption<LineSeriesOption | GridComponentOption | TooltipComponentOption>;

// 项目级：所有 useEcharts / <EChart> 调用都按它检查
declare module "react-use-echarts" {
  interface Register {
    option: AppOption;
  }
}

// ……或按调用指定
const { setOption } = useEcharts<AppOption>({ option });
<EChart<AppOption> option={option} />;
```

类型参数同样作用于命令式的 `setOption`。`react-use-echarts/server` 是独立入口，有它自己的 `Register`（服务端注册的模块可以与客户端不同）：通过 `declare module "react-use-echarts/server"` 或类型参数来收窄 `<EChartStatic>`。

### 事件处理

支持简写（函数）和完整配置（带 query/context 的对象）两种写法。已知 echarts 事件的 `params` 类型会从 `EChartsEventPayloadMap` 自动推导，无需手动断言。已提供类型的事件：鼠标事件、`selectchanged`、`highlight` / `downplay`、`axisbreakchanged`、`legend*` 系列事件、`datazoom`（范围直接在事件上，inside 缩放时批量放在 `batch` 中）、`timelinechanged` / `timelineplaychanged`、`rendered` 与 `finished`。

```tsx
useEcharts({
  option,
  onEvents: {
    // params 自动推导为 ECElementEvent
    click: (params) => console.log("clicked", params.data),
    mouseover: {
      handler: (params) => console.log("hovered", params.value),
      query: "series",
    },
    // params 自动推导为 SelectChangedEvent
    selectchanged: (params) => console.log("selection changed", params),
  },
});
```

事件名加上 `zr:` 前缀即可监听底层 zrender 实例的事件 —— 空白区域的点击不会触发 ECharts 自身的 `click`，只能这样捕获。指针事件的 handler 收到的是 zrender 的事件对象（`offsetX` / `offsetY`，命中图形时带 `target`）；`zr:rendered` 收到 `{ elapsedTime }`，`zr:globalout` 收到 `{ type, event }`（见 `ZREventPayloadMap`）：

```tsx
useEcharts({
  option,
  onEvents: {
    "zr:click": (event) => {
      if (!event.target) console.log("空白区域", event.offsetX, event.offsetY);
    },
  },
});
```

自定义事件名（如通过 `echarts.registerAction()` 注册）会回退到开放索引签名，`params` 类型较宽松。若要为自定义事件获得类型化 payload，可对 `EChartsEventPayloadMap` 做 module augmentation：

```ts
declare module "react-use-echarts" {
  interface EChartsEventPayloadMap {
    "my-custom-action": { foo: number; bar: string };
  }
}
```

### 加载状态

```tsx
const [loading, setLoading] = useState(true);

useEcharts({
  option,
  showLoading: loading,
  loadingOption: { text: "加载中..." },
});
```

### 用 React 渲染 tooltip 与数据视图

ECharts 允许 `tooltip.formatter` 和工具箱的 `dataView.optionToContent` 返回 DOM 节点。`react-use-echarts/portal` 中的 hook 提供这个节点，并通过 portal 把你的 React 树渲染进去，因此内容可以使用 context、state 和事件处理：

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

- `formatter` 在 hook 生命周期内引用稳定；`portal` 自身不输出 DOM —— 放在同一组件内任意位置即可。
- 指针移动时只有 tooltip 内容重新渲染，持有图表的组件不会。
- 仅支持 HTML tooltip（默认的 `renderMode`）。需要与内容交互时设置 `tooltip.enterable: true`。一个 hook 对应一个图表。
- `useChartDataView((option) => <Table option={option} />)` 以同样方式返回 `{ optionToContent, portal }`，用于 `toolbox.feature.dataView`。
- 两个回调的签名与 ECharts 的声明一致，可以直接赋给 option。类型参数只收窄 `render` 收到的参数 —— 轴触发的 tooltip 用 `useChartTooltip<CallbackDataParams[]>(…)`，数据视图用 `useChartDataView<MyOption>(…)`。

### 图表联动

为多个图表指定相同的 `group` ID，tooltip、highlight 等交互将自动同步：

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

### 懒加载

延迟初始化图表，直到元素滚动进入视口：

```tsx
useEcharts({ option, lazyInit: true });

// 自定义 IntersectionObserver 配置
useEcharts({
  option,
  lazyInit: { rootMargin: "200px", threshold: 0.5 },
});
```

- **默认值** — 未提供的观察器配置默认使用 `root: null`、`rootMargin: "50px"` 和 `threshold: 0`：容器任意部分进入视口外扩 50px 的范围即初始化。大于 `0` 的 `threshold` 要求容器自身有相应比例可见，而远大于视口（或其所在滚动区域）的容器永远达不到该比例，图表也就永远不会初始化。独立导出的 `useLazyInit(options)` 使用相同默认值，并返回自己的 `{ ref, isInView }` callback-ref 组合。
- **支持的配置** — 参数类型为 `IntersectionObserverInit`；`root`、`rootMargin`、`threshold` 和 `scrollMargin` 会转发给观察器（不支持 `scrollMargin` 的浏览器会忽略它）。
- **一次性锁存** — 「懒」指「首次可见前推迟初始化」，而非持续追踪可见性。一旦元素相交过，图表在该 Hook 的生命周期内保持已初始化：更换容器 DOM 节点或将 `lazyInit` 关闭后再开启都不会重新观察；立即模式初始化后再开启 `lazyInit` 也不会销毁图表（与 `<img loading>` 在加载完成后改为 `"lazy"` 的行为一致）。若需重新进入推迟状态，请重新挂载组件。
- **非法配置不会导致图表不可用** — 超出范围的 `threshold`、缺少单位的 `rootMargin`、既非 `Element` 也非 `Document` 的 `root` 都会让 `IntersectionObserver` 构造函数抛错，此时 Hook 会通过 `console.error`（而非 `onError`）输出并降级为立即初始化。

### 自动 resize

默认开启：容器尺寸变化时由 `ResizeObserver` resize 图表，每个动画帧最多一次；后台标签页回到前台时会补上期间的变化。尺寸没有变化的回调不做任何事，因此 observer 的首次回调不会打断入场动画。传入对象可进一步调整：

```tsx
useEcharts({
  option,
  autoResize: {
    throttle: 200, // 每 200 ms 最多一次（尾部）resize
    onResize: () => console.log("图表已 resize"),
  },
});
```

canvas 图表按创建时的 `devicePixelRatio` 绘制。`followDevicePixelRatio: true` 会在像素比变化时（窗口移到另一块屏幕，或页面缩放）按新的像素比重建图表以保持清晰 —— 代价是实例的交互状态会丢失，因此需要显式开启。

### 配合 `<Activity>` 保活

在 React 的 `<Activity mode="hidden">` 内，图表会保留它的 ECharts 实例：缩放范围、图例选择、追加的数据和动画状态在子树重新显示时都还在，也不会重新初始化。隐藏期间发生的 prop 变化会在显示时应用。图表真正卸载时（包括被隐藏的边界被移除时）实例才会销毁。

```tsx
<Activity mode={tab === "sales" ? "visible" : "hidden"}>
  <EChart option={salesOption} />
</Activity>
```

隐藏期间 `instance` 为 `undefined`，事件监听被解绑 —— 与 React 断开的其他 effect 一致。

已显示过的 `<Suspense>` 边界再次挂起时同理：React 把内容藏到 fallback 之后，图表恢复显示时仍是同一个实例。

### 服务端渲染

有两种方式把图表放进服务端 HTML，都基于 ECharts 的服务端 SVG 渲染模式（不需要 DOM 或 canvas）。

**静态 SVG，不需要客户端 JavaScript** —— `react-use-echarts/server` 没有 `"use client"` 指令，因此 `<EChartStatic>` 可用于 React Server Component：

```tsx
// app/page.tsx（Server Component）
import { EChartStatic, registerEchartsFull } from "react-use-echarts/server";

registerEchartsFull(); // 或用 echarts.use([SVGRenderer, …]) 按需注册

export default function Page() {
  return <EChartStatic option={option} width={600} height={400} />;
}
```

同一入口还导出 `renderChartToSVGString(option, { width, height, theme?, locale?, useViewBox? })`，可用于路由处理函数、邮件和构建脚本。

**可交互图表，hydration 之前即可见** —— `<EChart ssr>` 在服务端把图表渲染为 SVG，hydration 不产生 mismatch，并在客户端图表初始化时（配合 `lazyInit` 则是滚动进入视口时）由它替换占位图：

```tsx
"use client";
import { EChart } from "react-use-echarts";
import { registerEchartsFull } from "react-use-echarts/preset-full";

registerEchartsFull(); // 服务端同样会执行：那里也必须注册 SVG 渲染器

export function MyChart() {
  return (
    <EChart option={option} ssr={{ width: 600, height: 400 }} style={{ width: 600, height: 400 }} />
  );
}
```

服务端没有布局信息，因此 `ssr` 需要给出渲染所用的像素尺寸；`theme="auto"` 在服务端按默认主题渲染。不传 `ssr` 时，服务端仍像以前一样只输出空容器。

### 在 Next.js（App Router）中使用

默认包入口、`portal`、`preset-full` 与 `themes/registry` 已标注 `"use client"`，因此
即便在 React Server Component 中 import 也不会把 ECharts 打入 server bundle。
把图表封装到自己的客户端组件里，再从任意 Server Component 直接 import：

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

加上 `ssr={{ width, height }}` 可让图表出现在首屏 HTML 中；不需要交互时，可直接在 Server Component 中使用 `react-use-echarts/server` 的 `<EChartStatic>`（见[服务端渲染](#服务端渲染)）。

> **仅 Pages Router：** 如果需要在 `getServerSideProps` / `getStaticProps`
> 的页面中强制仅在客户端渲染，可使用
> `dynamic(() => import("./components/MyChart").then((m) => m.MyChart), { ssr: false })`。
> 在 **App Router** 中，Server Component 不允许使用 `next/dynamic` 配合
> `ssr: false`——`"use client"` 指令已经能处理同样的需求。

## 注意事项

- **容器必须有明确尺寸** — 高度为 0 时图表不可见；请为容器设置 `height`（以及 `width` 如果不是 100%）。`<EChart />` 默认 `{ width: "100%", height: "100%" }`，未自行设置高度时父容器必须有显式高度。
- **不要忘记注册 ECharts 模块** — 忘记注册通常表现为 `Renderer 'undefined' is not imported` 报错，或图表静默不渲染；参见 [注册 ECharts 模块](#注册-echarts-模块)。开发模式下若 init 抛出 `… is not a constructor`，库还会打印一次性提示指向此处。
- **内联 `onEvents` 无需缓存** — 每个事件名只绑定一次代理函数，触发时调用最新一次渲染中的 handler，因此 handler 引用变化既不会重新绑定，也不会读到过期的 props。只有增删事件名、`query` 变化（浅比较）或 `context` 引用变化才会重新绑定。由于 ECharts 持有的是代理函数而非你的 handler，直接调用 `instance.off(name, yourHandler)` 无法移除通过 `onEvents` 绑定的监听，请改为从 `onEvents` 中删除对应条目。
- **不要让多个 `useEcharts` 共享同一个 DOM 元素** — 实例缓存会复用同一个 ECharts 实例并在开发模式下打印警告；多个 hook 的更新会互相覆盖。
- **`option` 更新由引用驱动** — 每个新的 `option` 引用都会调用 `setOption`；原地修改同一对象不会被观察到。父组件频繁渲染时应缓存昂贵 option，并在图表数据变化时替换外层对象。新 option 的应用方式见[更新 option](#更新-option)。
- **`initOpts`、自定义 `theme` 对象和 `setOptionOpts` 以 `JSON.stringify` 输出作为 key** — 分别创建但输出相同的对象视为未变化，因此可以内联；属性插入顺序会影响输出，字段相同但顺序不同也算变化。`initOpts` 或 `renderer` 变化会重建实例；`theme` 变化在现有实例上切换；`setOptionOpts` 变化会重新应用当前 `option`。缓存这些对象可避免重复序列化。不要原地修改它们：同一引用会被视为未变化。
- **命令式更新保留到下一次真实的 prop 变化** — `setOption`、`clear`、`appendData` 留在图表上的状态不受无关的重新渲染影响；下一次传入新的 `option` 引用或改变 `setOptionOpts` 的值时，会重新应用声明式 option；`theme` 变化也会按它重绘。
- **其余能力都在 `instance` 上** — Hook 只返回它必须跟踪的调用。读取与导出请通过响应式实例：`instance?.getDataURL()`、`instance?.getOption()`、`instance?.convertToPixel(…)`。

## API 参考

### `<EChart />` Props

封装了 `useEcharts` 的声明式组件。接受所有 Hook 选项作为 props，另外支持：

| Prop        | 类型                  | 默认值                              | 说明                                                                                                              |
| ----------- | --------------------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `style`     | `React.CSSProperties` | `{ width: '100%', height: '100%' }` | 容器样式（与默认样式合并）                                                                                        |
| `className` | `string`              | —                                   | 容器 CSS 类名                                                                                                     |
| `ref`       | `Ref<EChartHandle>`   | —                                   | 以 `EChartHandle`（`Omit<UseEchartsReturn, 'ref'>` —— 容器 ref 由 `<EChart>` 自管，不再暴露给外部）暴露命令式 API |
| `ssr`       | `{ width, height }`   | —                                   | 把图表以 SVG 渲染进服务端 HTML，按此像素尺寸（见[服务端渲染](#服务端渲染)）                                       |

其余原生 `div` 属性会透传到图表容器，包括 `id`、`role`、`aria-*`、`data-*`、
`tabIndex` 和 DOM 事件。由于 ECharts 自行管理容器内容，`children` 和
`dangerouslySetInnerHTML` 不被接受；`onError` 仍表示图表错误处理器。

### `useEcharts(options)`

#### 选项

除 `option`、`group`、`showLoading` 和 `onEvents` 外，其余选项都可以通过 [`<EChartsProvider>`](#应用级默认值) 设置默认值。

| 选项                     | 类型                                  | 默认值     | 说明                                                                                                                                                                                                         |
| ------------------------ | ------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `option`                 | `EChartsOption`                       | （必需）   | ECharts 配置选项，[声明式](#更新-option)应用。可通过类型参数或 `Register` 收窄类型（见[类型化的 option](#类型化的-option)）                                                                                  |
| `theme`                  | `string \| object`                    | —          | 任意已注册主题名、`"auto"`（系统配色）或自定义主题对象；变化时在现有实例上切换                                                                                                                               |
| `renderer`               | `'canvas' \| 'svg'`                   | `'canvas'` | 渲染器类型                                                                                                                                                                                                   |
| `lazyInit`               | `boolean \| IntersectionObserverInit` | `false`    | 基于 IntersectionObserver 的懒加载                                                                                                                                                                           |
| `group`                  | `string`                              | —          | 图表联动组 ID                                                                                                                                                                                                |
| `setOptionOpts`          | `SetOptionOpts`                       | —          | `setOption` 的默认选项，按值比较。在此设置 `notMerge` 或 `replaceMerge` 会关闭自动更新规划                                                                                                                   |
| `showLoading`            | `boolean`                             | `false`    | 是否显示加载指示器                                                                                                                                                                                           |
| `loadingOption`          | `LoadingOption`                       | —          | 加载指示器配置                                                                                                                                                                                               |
| `onEvents`               | `EChartsEvents`                       | —          | 事件处理器（`fn` 或 `{ handler, query?, context? }`）；`zr:` 前缀的事件名绑定到 zrender 实例                                                                                                                 |
| `autoResize`             | `boolean \| AutoResizeOptions`        | `true`     | 通过 ResizeObserver 自动 resize；可传 `{ throttle?, onResize? }` 调整                                                                                                                                        |
| `initOpts`               | `EChartsInitOpts`                     | —          | 传递给 `echarts.init()`（devicePixelRatio、locale、width 等）                                                                                                                                                |
| `followDevicePixelRatio` | `boolean`                             | `false`    | `window.devicePixelRatio` 变化时重建 canvas 图表（见[自动 resize](#自动-resize)）                                                                                                                            |
| `onError`                | `(error: unknown) => void`            | —          | 接收 `init`、`setOption`、主题切换、事件绑定、loading、resize、group 联动和命令式调用的错误。未提供时，effect 操作失败通过 `console.error` 输出，命令式方法重新抛出。动态重绑事件时的 `off()` 错误会直接抛出 |

#### 返回值

> 优先使用声明式 props（`option`、`theme`、`showLoading` 等）。Hook 只返回它必须感知的调用 —— 会改变图表内容、或需要它路由错误的那些。ECharts 提供的其余能力（导出图片、坐标转换、`getOption` 等）都在 `instance` 上。
> 实例未初始化时这些方法均为 no-op。实例抛出错误时：提供 `onError` 时路由错误；未提供时直接重新抛出。

返回的对象**引用稳定**：只有实时 `instance` 或容器元素变化时（初始化、销毁、容器替换）其引用才会改变，无关的重渲染不会。可以直接放进依赖数组。

| 属性             | 类型                                                                                 | 说明                                                                                                                      |
| ---------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| `ref`            | `RefCallback<HTMLDivElement>`                                                        | 挂载到图表容器的 callback ref。需与自有 ref 合并时用 [`mergeRefs`](#其他导出)                                             |
| `instance`       | `ECharts \| undefined`                                                               | 响应式 —— 初始化完成后为实例，未初始化与已销毁时为 `undefined`。通过 `useEffect([instance])` 订阅实时实例并在其上挂副作用 |
| `setOption`      | `(option: EChartsOption, opts?: SetOptionOpts) => void`                              | 动态更新图表配置（与 `setOptionOpts` 合并）                                                                               |
| `dispatchAction` | `(payload: Payload, opt?: boolean \| { silent?: boolean; flush?: boolean }) => void` | 派发 ECharts 动作（`highlight`、`downplay`、`showTip` 等）                                                                |
| `clear`          | `() => void`                                                                         | 清空当前图表内容                                                                                                          |
| `resize`         | `(opts?: ResizeOpts) => void`                                                        | 手动触发 resize；`ResizeOpts` 支持 `width`/`height`/`animation`/`silent`                                                  |
| `appendData`     | `(params: Parameters<ECharts["appendData"]>[0]) => void`                             | 向 series 流式追加数据                                                                                                    |

```tsx
const { ref, instance } = useEcharts({ option });

const download = () => {
  const url = instance?.getDataURL({ type: "png", pixelRatio: 2 });
  // …
};
```

### 其他导出

```tsx
import { EChartsProvider } from "react-use-echarts"; // 应用级默认值（见「应用级默认值」）
import { useLazyInit } from "react-use-echarts"; // 独立的懒加载 Hook -> { ref, isInView }
import { mergeRefs } from "react-use-echarts"; // 将多个 ref 合并为一个 callback ref
import { isBuiltinTheme, isKnownTheme, registerCustomTheme } from "react-use-echarts"; // 主题工具（不含 JSON）
import { registerBuiltinThemes } from "react-use-echarts/themes/registry"; // macarons 主题 JSON（~7KB）
import { registerEchartsFull } from "react-use-echarts/preset-full"; // 一行注册全套（参见「注册 ECharts 模块」）
import { useChartTooltip, useChartDataView } from "react-use-echarts/portal"; // 在 tooltip / 数据视图中渲染 React
import { EChartStatic, renderChartToSVGString } from "react-use-echarts/server"; // 静态 SVG，无 "use client"

// 所有导出类型：UseEchartsOptions, UseEchartsReturn, UseLazyInitReturn,
// EChartProps, EChartHandle, EChartsProviderProps, EChartsDefaults, EChartSSROptions,
// AutoResizeOptions, Register, RegisteredOption, EChartsEvents, EChartsEventConfig,
// EChartsEventHandler, EChartsEventPayloadMap, ZREventPayloadMap, EChartsInitOpts,
// BuiltinTheme, LoadingOption, Payload。
// EChartsOption、SetOptionOpts、ResizeOpts 也从 "echarts" 转出，方便统一导入。
```

`mergeRefs` 将节点分发到每个传入的 ref —— 支持 `RefObject`、旧式 callback ref、以及带 cleanup 的 React 19 callback ref —— 并对每次调用做隔离，第三方 ref 抛错不会拖垮图表：

```tsx
const myRef = useRef<HTMLDivElement>(null);
const { ref } = useEcharts({ option });
return <div ref={mergeRefs(ref, myRef)} style={{ height: 400 }} />;
```

## 从 `echarts-for-react` 迁移

绝大多数 prop 是 1:1 对应：`option`、`showLoading`、`loadingOption`、`className` 和 `autoResize`（3.0.3+）完全一致。其余对应关系：

| `echarts-for-react`       | `react-use-echarts`                       | 说明                                                                                                                            |
| ------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `theme`                   | `theme`                                   | 一致；`"macarons"` 需先调用 `registerBuiltinThemes()`（见[主题](#主题)）                                                        |
| `notMerge` / `lazyUpdate` | `setOptionOpts: { notMerge, lazyUpdate }` | 通常不再需要：被删掉的 series / 组件会[自动移除](#更新-option)；需要接管时再设置                                                |
| `onEvents`                | `onEvents`                                | 形态一致；也可写 `{ handler, query?, context? }` 进行 query/context 绑定                                                        |
| `onChartReady`            | `useEcharts` + 响应式 `instance`          | 见下方 effect 示例                                                                                                              |
| `opts.renderer`           | `renderer: 'canvas' \| 'svg'`             | 提升为顶层字段                                                                                                                  |
| `opts`（其他字段）        | `initOpts`                                | 结构相同，但不含 `renderer`（见上方顶层字段）；服务端渲染见[服务端渲染](#服务端渲染)                                            |
| `style`                   | `style`                                   | `<EChart />` 默认 `{ width: '100%', height: '100%' }`，父容器仍需显式高度                                                       |
| `shouldSetOption`         | 在父组件中自行控制 `option`               | 新的 `option` 引用会触发 `setOption`；如需自定义判断（深比较、节流、按应用状态门控），请在父组件中 memoize 或跳过 `option` prop |

`lazyInit`、`group`、`onError`、`<EChartsProvider>`、`ssr` 以及 `portal` 中的 hook 是新增能力，`echarts-for-react` 中没有对应项。

并排示例：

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
// chartRef.current?.instance 仅供命令式读取；
// instance 变化时，对象 ref 不会通知父组件。
```

若要获得类似 `onChartReady` 的响应式通知，请直接使用 Hook 返回的 `instance`（init/dispose 完成时触发 re-render），并通过 effect 订阅：

```tsx
const { ref, instance } = useEcharts({ option });

useEffect(() => {
  if (instance) onChartReady(instance);
}, [instance, onChartReady]);

return <div ref={ref} style={{ height: 400 }} />;
```

## 从 v3 迁移

v4 让 `option` 成为声明式的，主题变化不再重建图表，并把 Hook 的返回值精简为它必须跟踪的部分。

| v3                                                                        | v4                                           | 说明                                                                                                                        |
| ------------------------------------------------------------------------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `option` 更新总是合并                                                     | 被删掉的 series / 组件 / 设置会被移除        | 见[更新 option](#更新-option)。想保持纯合并，传 `setOptionOpts={{ notMerge: false }}`                                       |
| 用 `setOptionOpts={{ notMerge: true }}` / `replaceMerge` 来移除内容       | 可以去掉                                     | 设置了仍然生效 —— 它会关闭自动规划                                                                                          |
| `theme` 变化会销毁并重建实例                                              | 在现有实例上切换主题                         | `instance` 引用不变，因此 `useEffect([instance])` 不会再因主题变化而重新执行                                                |
| 返回值上的 `getOption`、`getWidth`、`getHeight`、`getDom`、`isDisposed`   | `instance?.getOption()` …                    | 这些封装已移除，直接调用实例                                                                                                |
| `getDataURL`、`getConnectedDataURL`、`renderToSVGString`、`getSvgDataURL` | `instance?.getDataURL()` …                   | ECharts 6.1.0 下 `getConnectedDataURL({})` 需要传参 —— 以前由封装代为补上                                                   |
| `convertToPixel`、`convertToLayout`、`convertFromPixel`、`containPixel`   | `instance?.convertToPixel(…)` …              | `ChartFinder`、`ChartLayout`、`ChartScaleValue` 类型随之移除                                                                |
| `autoResize: boolean`                                                     | `boolean \| { throttle?, onResize? }`        | 布尔值用法不变                                                                                                              |
| `useEcharts(options)` 不从 `option` 推断类型                              | `useEcharts<TOption>()` / `Register`         | 可选 —— 默认仍是 `EChartsOption`                                                                                            |
| `theme="light"` 把名字 `"light"` 传给 ECharts                             | `"light"` 即默认主题                         | 结果相同，除非你用 `echarts.registerTheme` 以 `"light"` 为名注册了自己的主题 —— 改用 `registerCustomTheme` 注册即可继续使用 |
| 仅支持 CSR                                                                | `<EChart ssr>` 与 `react-use-echarts/server` | 按需开启；不传 `ssr` 时服务端输出不变                                                                                       |

`onEvents` 的形态、`lazyInit`、`group`、错误路由以及 `preset-full` / `themes/registry` 子入口均未变化。从 v1 或 v2 升级？请先按 [v3 README](https://github.com/chensid/react-use-echarts/blob/v3.3.8/README-zh_CN.md#从-v2x-迁移) 完成迁移。

## 贡献

我们欢迎所有贡献。请先阅读[贡献指南](CONTRIBUTING.md)。

## 更新日志

每个版本的详细变更请查看[发布说明](https://github.com/chensid/react-use-echarts/releases)。

## 许可证

[MIT](./LICENSE.txt) © [Ethan](https://github.com/chensid)
