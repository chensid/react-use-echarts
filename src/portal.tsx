"use client";

/**
 * react-use-echarts/portal
 *
 * React content inside DOM that ECharts owns: the tooltip and the toolbox's
 * data view. ECharts lets `tooltip.formatter` and `dataView.optionToContent`
 * return a DOM node; these hooks hand it one and render your React tree into
 * it through a portal, so the content keeps context, state and event handlers.
 *
 * 在 ECharts 管理的 DOM（tooltip、工具箱的数据视图）里渲染 React 内容。ECharts 允许
 * `tooltip.formatter` 与 `dataView.optionToContent` 返回 DOM 节点；这些 hook 提供该节点，
 * 并通过 portal 把 React 树渲染进去，因此内容可以使用 context、state 和事件处理。
 *
 * @packageDocumentation
 */

import { useState, type ReactNode } from "react";
import type { ToolboxComponentOption, TooltipComponentFormatterCallbackParams } from "echarts";
import { ChartPortal } from "./components/ChartPortal";
import { createPortalStore } from "./utils/portal-store";

type DataViewFeature = NonNullable<NonNullable<ToolboxComponentOption["feature"]>["dataView"]>;

/**
 * What ECharts passes to `toolbox.feature.dataView.optionToContent`: the
 * chart's current option. Derived from ECharts' own declaration, so the
 * callback `useChartDataView` returns is assignable to that field.
 * ECharts 传给 `toolbox.feature.dataView.optionToContent` 的参数，即图表当前的 option。
 */
export type ChartDataViewOption = Parameters<NonNullable<DataViewFeature["optionToContent"]>>[0];

function useChartPortal<TPayload>(render: (payload: TPayload) => ReactNode) {
  const [store] = useState(createPortalStore<TPayload>);
  return { callback: store.callback, portal: <ChartPortal store={store} render={render} /> };
}

/**
 * Return type of `useChartTooltip`.
 * `useChartTooltip` 的返回类型。
 */
export interface UseChartTooltipReturn {
  /**
   * Put this on `tooltip.formatter` (component, series or data level). Stable
   * for the hook's lifetime, so it is safe inside a memoized `option`.
   * 赋给 `tooltip.formatter`（组件、series 或数据项级别均可）。在 hook 生命周期内引用稳定，
   * 可放心用于 memo 过的 `option`。
   */
  formatter: (params: TooltipComponentFormatterCallbackParams) => HTMLElement;
  /**
   * Render this anywhere in the component that calls the hook. It outputs no
   * DOM of its own; it is where the tooltip content is mounted from.
   * 在调用该 hook 的组件内任意位置渲染它。它自身不输出 DOM，是 tooltip 内容的挂载来源。
   */
  portal: ReactNode;
}

/**
 * Render the chart tooltip with React.
 * 用 React 渲染图表 tooltip。
 *
 * `render` receives what ECharts passes to `tooltip.formatter` (an array for
 * `trigger: "axis"`). The type argument narrows that parameter for `render`
 * only — e.g. `CallbackDataParams[]` for an axis tooltip; the returned
 * `formatter` always has the signature ECharts declares, so it can be assigned
 * to `tooltip.formatter` at component, series or data level as it is. The content is committed right after ECharts asks for
 * it, so the first placement of a tooltip is measured before its content is
 * in; set `tooltip.enterable: true` to interact with it. HTML tooltips only
 * (`renderMode: "html"`, the default). One hook serves one chart.
 * `render` 接收 ECharts 传给 `tooltip.formatter` 的参数（`trigger: "axis"` 时为数组）。
 * 内容在 ECharts 请求之后立即提交，因此 tooltip 首次定位时内容尚未就绪；需要与其交互时设置
 * `tooltip.enterable: true`。仅支持 HTML tooltip（默认的 `renderMode: "html"`）。一个 hook
 * 对应一个图表。
 *
 * @example
 * ```tsx
 * const tooltip = useChartTooltip((params) => <MyTooltip items={params} />);
 * const option = useMemo(
 *   () => ({ tooltip: { trigger: "axis", formatter: tooltip.formatter }, series }),
 *   [tooltip.formatter, series],
 * );
 * return (
 *   <>
 *     <EChart option={option} />
 *     {tooltip.portal}
 *   </>
 * );
 * ```
 */
export function useChartTooltip<TParams = TooltipComponentFormatterCallbackParams>(
  render: (params: TParams) => ReactNode,
): UseChartTooltipReturn {
  const { callback, portal } = useChartPortal(
    // `TParams` is the caller's statement about what this chart's tooltip gets.
    render as (params: TooltipComponentFormatterCallbackParams) => ReactNode,
  );
  return { formatter: callback, portal };
}

/**
 * Return type of `useChartDataView`.
 * `useChartDataView` 的返回类型。
 */
export interface UseChartDataViewReturn {
  /**
   * Put this on `toolbox.feature.dataView.optionToContent`. Stable for the
   * hook's lifetime.
   * 赋给 `toolbox.feature.dataView.optionToContent`。在 hook 生命周期内引用稳定。
   */
  optionToContent: (option: ChartDataViewOption) => HTMLElement;
  /**
   * Render this anywhere in the component that calls the hook.
   * 在调用该 hook 的组件内任意位置渲染它。
   */
  portal: ReactNode;
}

/**
 * Render the toolbox data view with React. `render` receives the chart's
 * current option, as ECharts passes it to `optionToContent`. The type argument
 * narrows that parameter for `render` only (e.g. to your chart's option type);
 * the returned `optionToContent` always has the signature ECharts declares.
 * 用 React 渲染工具箱的数据视图。`render` 接收图表当前的 option（即 ECharts 传给
 * `optionToContent` 的参数）。
 *
 * @example
 * ```tsx
 * const dataView = useChartDataView((option) => <DataTable option={option} />);
 * // option.toolbox.feature.dataView = { optionToContent: dataView.optionToContent }
 * // …and render {dataView.portal}
 * ```
 */
export function useChartDataView<TOption = ChartDataViewOption>(
  render: (option: TOption) => ReactNode,
): UseChartDataViewReturn {
  const { callback, portal } = useChartPortal(render as (option: ChartDataViewOption) => ReactNode);
  return { optionToContent: callback, portal };
}
