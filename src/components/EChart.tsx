import { use, useImperativeHandle, useState, type Ref } from "react";
import type { EChartsCoreOption } from "echarts/core";
import { EChartsContext } from "../context";
import { useEcharts } from "../hooks/use-echarts";
import type { EChartHandle, EChartProps, RegisteredOption } from "../types";
import { reportEffectError } from "../utils/error";
import { renderChartToSVGString, type RenderChartOptions } from "../utils/render-svg";

function renderPlaceholder(
  option: EChartsCoreOption,
  options: RenderChartOptions,
  onError: ((error: unknown) => void) | undefined,
): string {
  try {
    return renderChartToSVGString(option, options);
  } catch (error) {
    reportEffectError(error, onError, "ECharts server render failed:");
    return "";
  }
}

/**
 * Declarative EChart component — thin wrapper around useEcharts
 * 声明式 EChart 组件 — useEcharts 的薄封装
 *
 * Default container style: `{ width: '100%', height: '100%' }`, overridable via
 * `style`; the parent needs an explicit height.
 *
 * @example
 * ```tsx
 * <EChart option={{ series: [{ type: 'line', data: [1,2,3] }] }} />
 * ```
 */
export function EChart<TOption extends EChartsCoreOption = RegisteredOption>({
  ref,
  option,
  theme,
  renderer,
  lazyInit,
  group,
  setOptionOpts,
  showLoading,
  loadingOption,
  onEvents,
  autoResize,
  initOpts,
  followDevicePixelRatio,
  onError,
  ssr,
  style,
  // Runtime JS callers can bypass the TypeScript exclusions; discard both
  // content-owning props so React never competes with ECharts for this div.
  children: _children,
  dangerouslySetInnerHTML: _dangerouslySetInnerHTML,
  ...containerProps
}: EChartProps<NoInfer<TOption>> & { ref?: Ref<EChartHandle<TOption>> }) {
  // Not worth a memo cache: this is a pass-through to `useEcharts`, which
  // already compares every option by reference or by key, and caching the
  // twenty-odd props costs about 1.1 kB gzip in the main entry.
  "use no memo";
  const chart = useEcharts<TOption>({
    option,
    theme,
    renderer,
    lazyInit,
    group,
    setOptionOpts,
    showLoading,
    loadingOption,
    onEvents,
    autoResize,
    initOpts,
    followDevicePixelRatio,
    onError,
  });
  // Strip `ref` so external callers can't reassign the container via
  // `handle.ref(otherNode)` (see EChartHandle).
  useImperativeHandle(ref, () => {
    const { ref: _containerRef, ...api } = chart;
    return api;
  }, [chart]);

  // Server placeholder. The whole `dangerouslySetInnerHTML` object is decided
  // once and never changes afterwards: React 19.2 writes `innerHTML` again
  // whenever it is handed a new object (19.3 compares the `__html` strings),
  // which would wipe the chart ECharts has drawn into the container. With one
  // object for the component's whole life the container is left to ECharts.
  //   - no `ssr`: `null`, the prop is not set at all;
  //   - on the server: the chart as an SVG string;
  //   - in the browser: "" — hydration keeps the server's markup as it is
  //     (hence `suppressHydrationWarning`), and the live chart replaces it
  //     when it initializes.
  const defaults = use(EChartsContext);
  const [placeholder] = useState<{ __html: string } | null>(() => {
    if (!ssr) return null;
    if (typeof document !== "undefined") return { __html: "" };
    return {
      __html: renderPlaceholder(
        option,
        {
          width: ssr.width,
          height: ssr.height,
          theme: theme ?? defaults?.theme,
          locale: (initOpts ?? defaults?.initOpts)?.locale,
        },
        onError ?? defaults?.onError,
      ),
    };
  });

  const { ref: containerRef } = chart;
  return (
    <div
      {...containerProps}
      ref={containerRef}
      style={{ width: "100%", height: "100%", ...style }}
      {...(placeholder === null
        ? null
        : { suppressHydrationWarning: true, dangerouslySetInnerHTML: placeholder })}
    />
  );
}
