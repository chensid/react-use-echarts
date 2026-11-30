"use client";

/**
 * react-use-echarts/preset-full
 *
 * Sugar entry that registers the full ECharts chart/component/renderer/feature
 * surface against the shared global registry. Call `registerEchartsFull()`
 * once at your application entry to get the equivalent of `import "echarts"`
 * with an explicit registry choice. The default package entry imports only
 * `echarts/core`, so consumers that skip this preset can keep selective builds
 * small instead of paying for the full ECharts surface.
 *
 * For tree-shake-friendly production builds, skip this and call
 * `echarts.use([...])` selectively with only the modules you render.
 *
 * This entry is client code (`"use client"`). Server code that renders charts
 * (`react-use-echarts/server`) gets the same function from that entry.
 *
 * react-use-echarts/preset-full 子入口 — 在应用入口调用一次
 * `registerEchartsFull()` 即可注册全套图表/组件/渲染器/特性，等价于
 * `import "echarts"` 的完整 registry。默认入口只导入 `echarts/core`，因此
 * 不使用此 preset 的应用仍可通过按需 `echarts.use([...])` 保持较小体积。
 *
 * @packageDocumentation
 */

export { registerEchartsFull } from "./utils/register-full";
