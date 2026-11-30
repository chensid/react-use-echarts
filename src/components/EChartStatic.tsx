import type { ComponentPropsWithoutRef } from "react";
import type { EChartsCoreOption } from "echarts/core";
import type { RegisteredOption } from "../types";
import { renderChartToSVGString, type RenderChartOptions } from "../utils/render-svg";

/**
 * Props for `<EChartStatic>`: the option, the render settings, and native
 * `div` attributes for the wrapper.
 * `<EChartStatic>` 的属性：option、渲染配置，以及外层 div 的原生属性。
 */
export type EChartStaticProps<TOption extends EChartsCoreOption = RegisteredOption> =
  RenderChartOptions &
    Omit<
      ComponentPropsWithoutRef<"div">,
      keyof RenderChartOptions | "children" | "dangerouslySetInnerHTML"
    > & {
      /** ECharts configuration. ECharts 配置项。 */
      option: TOption;
    };

/**
 * A chart rendered to static SVG markup. Uses no hooks and ships no client
 * code, so it works as a React Server Component; interactivity is limited to
 * what the SVG itself carries (ECharts' CSS entry animations, native `<title>`
 * tooltips). For an interactive chart whose server HTML already shows it, use
 * `<EChart ssr>` from the main entry instead.
 * 渲染为静态 SVG 的图表。不使用 hook、不产生客户端代码，可作为 React Server Component 使用；
 * 交互仅限 SVG 自带的能力。若需要可交互且服务端 HTML 即可见的图表，请使用主入口的
 * `<EChart ssr>`。
 *
 * @example
 * ```tsx
 * // app/page.tsx (Server Component)
 * import { EChartStatic, registerEchartsFull } from "react-use-echarts/server";
 *
 * registerEchartsFull();
 *
 * export default function Page() {
 *   return <EChartStatic option={option} width={600} height={400} />;
 * }
 * ```
 */
export function EChartStatic<TOption extends EChartsCoreOption = RegisteredOption>({
  option,
  width,
  height,
  theme,
  locale,
  useViewBox,
  style,
  ...containerProps
}: EChartStaticProps<NoInfer<TOption>>) {
  const svg = renderChartToSVGString(option, { width, height, theme, locale, useViewBox });
  return (
    <div
      {...containerProps}
      style={{ width, height, ...style }}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
