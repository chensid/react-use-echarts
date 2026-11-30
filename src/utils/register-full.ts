import * as echarts from "echarts/core";
import * as Charts from "echarts/charts";
import * as Components from "echarts/components";
import * as Features from "echarts/features";
import * as Renderers from "echarts/renderers";

/**
 * Register all built-in ECharts charts, components, renderers and features.
 *
 * Idempotent: safe to call multiple times — ECharts' internal `use` already
 * deduplicates by reference. Call once at app entry, before the first
 * `useEcharts()` render.
 *
 * 一次性注册全部内置图表/组件/渲染器/特性。重复调用安全
 * （ECharts 内部已做去重）。建议在应用入口调用一次。
 */
export function registerEchartsFull(): void {
  echarts.use([
    ...Object.values(Renderers),
    ...Object.values(Charts),
    ...Object.values(Components),
    ...Object.values(Features),
  ] as unknown as Parameters<typeof echarts.use>[0]);
}
