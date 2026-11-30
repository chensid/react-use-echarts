/**
 * react-use-echarts/server
 *
 * Charts without client JavaScript. Unlike the other entries this one carries
 * no `"use client"` directive: it uses ECharts' server-side SVG mode, touches
 * no DOM, and runs wherever React renders — a React Server Component, SSR/SSG,
 * a route handler, a build script.
 *
 * Register the SVG renderer and the charts/components you use in the same
 * (server) module graph: `registerEchartsFull()` from this entry for the
 * everything-included path, or `echarts.use([SVGRenderer, …])` selectively.
 *
 * 不需要客户端 JavaScript 的图表。本入口没有 `"use client"` 指令：使用 ECharts 的服务端 SVG
 * 渲染，不接触 DOM，可在任何 React 渲染环境运行（Server Component、SSR/SSG、路由处理函数、
 * 构建脚本）。需在同一（服务端）模块图中注册 SVG 渲染器及所用图表/组件。
 *
 * @packageDocumentation
 */

export { EChartStatic, type EChartStaticProps } from "./components/EChartStatic";
// Each entry is built on its own, so this is this entry's `Register`: the
// server may register a different set of ECharts modules than the client, and
// `declare module "react-use-echarts/server"` narrows `EChartStatic`.
export type { Register, RegisteredOption } from "./types";
export { renderChartToSVGString, type RenderChartOptions } from "./utils/render-svg";
export { registerEchartsFull } from "./utils/register-full";
