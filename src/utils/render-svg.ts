import * as echarts from "echarts/core";
import type { EChartsCoreOption } from "echarts/core";
import type { EChartsInitOpts } from "../types";
import { resolveTheme } from "../themes";

/**
 * Settings for rendering a chart to an SVG string without a DOM.
 * 无 DOM 环境下将图表渲染为 SVG 字符串的配置。
 */
export interface RenderChartOptions {
  /** Width of the chart, in pixels. 图表宽度（像素）。 */
  width: number;
  /** Height of the chart, in pixels. 图表高度（像素）。 */
  height: number;
  /**
   * Theme name or theme object, resolved like the `theme` option of
   * `useEcharts`. `"auto"` cannot be known without a browser and renders the
   * default theme.
   * 主题名或主题对象，解析方式同 `useEcharts` 的 `theme`。`"auto"` 在无浏览器环境下无法判断，
   * 按默认主题渲染。
   */
  theme?: string | object;
  /** Locale passed to `echarts.init`. 传给 `echarts.init` 的 locale。 */
  locale?: EChartsInitOpts["locale"];
  /**
   * Emit a `viewBox` next to `width` / `height`, so the SVG scales when CSS
   * resizes it. ECharts' own default.
   * 在 `width` / `height` 之外输出 `viewBox`，使 SVG 在被 CSS 调整尺寸时等比缩放（ECharts 默认行为）。
   * @default true
   */
  useViewBox?: boolean;
}

/**
 * Render an option to an SVG string with ECharts' server-side mode: no DOM, no
 * canvas, and the instance is disposed before returning. The SVG renderer and
 * every chart/component the option uses must be registered in the environment
 * this runs in.
 * 以 ECharts 的服务端渲染模式把 option 渲染为 SVG 字符串：不需要 DOM 或 canvas，返回前即销毁
 * 实例。运行环境中必须已注册 SVG 渲染器以及 option 用到的图表/组件。
 */
export function renderChartToSVGString(
  option: EChartsCoreOption,
  { width, height, theme, locale, useViewBox }: RenderChartOptions,
): string {
  const chart = echarts.init(null, resolveTheme(theme === "auto" ? undefined : theme), {
    renderer: "svg",
    ssr: true,
    width,
    height,
    locale,
  });
  try {
    chart.setOption(option);
    return chart.renderToSVGString({ useViewBox });
  } finally {
    chart.dispose();
  }
}
