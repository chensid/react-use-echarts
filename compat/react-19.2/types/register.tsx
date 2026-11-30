/**
 * Compile-only (`tsc --noEmit`): the published declarations, as a consumer's
 * project sees them — against React 19.2's types, with `Register` augmented.
 * A program of its own (see tsconfig.json here): an augmentation is global to
 * the program, and the tests next door use the unnarrowed option type.
 */
import type { BarSeriesOption, LineSeriesOption } from "echarts/charts";
import type { ComposeOption } from "echarts/core";
import type { DefaultLabelFormatterCallbackParams, EChartsOption } from "echarts";
import { EChart, useEcharts, type EChartsEvents } from "react-use-echarts";
import { useChartDataView, useChartTooltip } from "react-use-echarts/portal";
import { EChartStatic } from "react-use-echarts/server";

// Each entry has its own `Register`: the main one is narrowed to line charts,
// the server one to bar charts, and neither leaks into the other.
declare module "react-use-echarts" {
  interface Register {
    option: ComposeOption<LineSeriesOption>;
  }
}
declare module "react-use-echarts/server" {
  interface Register {
    option: ComposeOption<BarSeriesOption>;
  }
}

const line = { series: [{ type: "line" as const, data: [1] }] };
const bar = { series: [{ type: "bar" as const, data: [1] }] };

export function Registered() {
  useEcharts({ option: line });
  // @ts-expect-error the main entry is registered for line charts
  useEcharts({ option: bar });
  // A type argument still overrides the registration.
  useEcharts<EChartsOption>({ option: bar });
  return (
    <>
      <EChart option={line} />
      {/* @ts-expect-error the main entry is registered for line charts */}
      <EChart option={bar} />
      <EChartStatic width={1} height={1} option={bar} />
      {/* @ts-expect-error the server entry is registered for bar charts */}
      <EChartStatic width={1} height={1} option={line} />
    </>
  );
}

// The portal callbacks go into an ECharts option as they are, no casts.
export function usePortalOption(): EChartsOption {
  const tooltip = useChartTooltip((params) =>
    Array.isArray(params) ? params.length : params.name,
  );
  const axis = useChartTooltip<DefaultLabelFormatterCallbackParams[]>((params) => params.length);
  const dataView = useChartDataView((option) => Object.keys(option).length);
  return {
    tooltip: { trigger: "axis", formatter: axis.formatter },
    toolbox: { feature: { dataView: { optionToContent: dataView.optionToContent } } },
    series: [{ type: "line", data: [1], tooltip: { formatter: tooltip.formatter } }],
  };
}

export const events: EChartsEvents = {
  "zr:click": (event) => event.offsetX + event.offsetY,
  "zr:rendered": (event) => event.elapsedTime.toFixed(1),
  // @ts-expect-error a pointer event has no elapsedTime
  "zr:mousemove": (event) => event.elapsedTime,
};
