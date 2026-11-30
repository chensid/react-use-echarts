import { describe, expect, it } from "vite-plus/test";
import * as publicApi from "../../index";
import type { ComposeOption } from "echarts/core";
import type { LineSeriesOption } from "echarts/charts";
import type { GridComponentOption } from "echarts/components";
import type { DefaultLabelFormatterCallbackParams as CallbackDataParams } from "echarts";
import { useChartDataView, useChartTooltip } from "../../portal";
import type {
  AutoResizeOptions,
  BuiltinTheme,
  EChartHandle,
  EChartProps,
  EChartsEventConfig,
  EChartsEventHandler,
  EChartsEventPayloadMap,
  EChartsEvents,
  EChartsDefaults,
  EChartsInitOpts,
  EChartsOption,
  EChartsProviderProps,
  EChartSSROptions,
  LoadingOption,
  Payload,
  Register,
  RegisteredOption,
  ResizeOpts,
  SetOptionOpts,
  UseEchartsOptions,
  UseEchartsReturn,
  UseLazyInitReturn,
} from "../../index";

type Assert<T extends true> = T;
type IsNever<T> = [T] extends [never] ? true : false;

type AxisBreakActionName = "collapseAxisBreak" | "expandAxisBreak" | "toggleAxisBreak";
type AxisBreakEventIsPresent = Assert<
  "axisbreakchanged" extends keyof EChartsEventPayloadMap ? true : false
>;
type AxisBreakActionsAreNotEvents = Assert<
  IsNever<Extract<keyof EChartsEventPayloadMap, AxisBreakActionName>>
>;
type PublicTypeExports = {
  AutoResizeOptions: AutoResizeOptions;
  BuiltinTheme: BuiltinTheme;
  EChartHandle: EChartHandle;
  EChartProps: EChartProps;
  EChartsEventConfig: EChartsEventConfig;
  EChartsEventHandler: EChartsEventHandler;
  EChartsEventPayloadMap: EChartsEventPayloadMap;
  EChartsEvents: EChartsEvents;
  EChartsDefaults: EChartsDefaults;
  EChartsInitOpts: EChartsInitOpts;
  EChartsOption: EChartsOption;
  EChartsProviderProps: EChartsProviderProps;
  EChartSSROptions: EChartSSROptions;
  LoadingOption: LoadingOption;
  Payload: Payload;
  Register: Register;
  RegisteredOption: RegisteredOption;
  ResizeOpts: ResizeOpts;
  SetOptionOpts: SetOptionOpts;
  UseEchartsOptions: UseEchartsOptions;
  UseEchartsReturn: UseEchartsReturn;
  UseLazyInitReturn: UseLazyInitReturn;
};
type PublicTypeExportsAreReachable = Assert<keyof PublicTypeExports extends string ? true : false>;

const axisBreakEventIsPresent: AxisBreakEventIsPresent = true;
const axisBreakActionsAreNotEvents: AxisBreakActionsAreNotEvents = true;
const publicTypeExportsAreReachable: PublicTypeExportsAreReachable = true;

// Without a `Register` augmentation every API defaults to the full EChartsOption.
type IsEqual<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type DefaultOptionIsFull = Assert<IsEqual<RegisteredOption, EChartsOption>>;
const defaultOptionIsFull: DefaultOptionIsFull = true;

// A type argument narrows `option` and the imperative `setOption` to the
// modules an app registers.
type LineOnlyOption = ComposeOption<LineSeriesOption | GridComponentOption>;
const lineOnly: UseEchartsOptions<LineOnlyOption> = {
  option: { series: [{ type: "line", data: [1, 2, 3] }] },
};
const pieIsRejected: UseEchartsOptions<LineOnlyOption> = {
  // @ts-expect-error — "pie" is not part of the composed option.
  option: { series: [{ type: "pie", data: [1, 2, 3] }] },
};
type NarrowedSetOption = Parameters<UseEchartsReturn<LineOnlyOption>["setOption"]>[0];
type SetOptionFollowsTheOption = Assert<IsEqual<NarrowedSetOption, LineOnlyOption>>;
const setOptionFollowsTheOption: SetOptionFollowsTheOption = true;

// The return surface is the reactive instance plus the calls the hook tracks.
type ReturnKeys = Assert<
  IsEqual<
    keyof UseEchartsReturn,
    "ref" | "instance" | "setOption" | "resize" | "dispatchAction" | "clear" | "appendData"
  >
>;
const returnKeys: ReturnKeys = true;

// Handler params are inferred for documented events without annotations.
const typedEvents: EChartsEvents = {
  legendselectchanged: (params) => params.selected[params.name] satisfies boolean | undefined,
  legendselectall: (params) => params.legendIndex satisfies number[],
  datazoom: (params) => (params.batch?.[0]?.start ?? params.start) satisfies number | undefined,
  selectchanged: (params) => params.fromAction satisfies "select" | "unselect" | "toggleSelected",
  rendered: (params) => params.elapsedTime satisfies number,
  finished: () => undefined,
  // zrender pointer events (blank-area clicks included) carry pixel coordinates.
  "zr:click": (event) => event.offsetX satisfies number,
  "zr:mousewheel": (event) => event.stop(),
  // The two zrender events that are not pointer events have their own payloads.
  "zr:rendered": (event) => event.elapsedTime satisfies number,
  "zr:globalout": (event) => event.event satisfies Event,
  // @ts-expect-error — legend payloads carry `selected`, not `data`.
  legendselected: (params) => params.data,
};

const zrPayloadsAreNotAllPointerEvents: EChartsEvents = {
  // @ts-expect-error — a frame report has no `stop()`.
  "zr:rendered": (event) => event.stop(),
  // @ts-expect-error — nor does `globalout`, and it has no coordinates.
  "zr:globalout": (event) => event.offsetX,
  // A name the library does not list stays open.
  "zr:custom": (event: { anything: string }) => event.anything,
};

// The callbacks the portal hooks return go where the README puts them, whatever
// the type argument: it only narrows what `render` receives.
type TooltipReturn = ReturnType<typeof useChartTooltip>;
type DataViewReturn = ReturnType<typeof useChartDataView>;
declare const tooltip: TooltipReturn;
declare const dataView: DataViewReturn;
const portalCallbacksFitTheOption = (): EChartsOption => ({
  tooltip: { trigger: "axis", formatter: tooltip.formatter },
  toolbox: { feature: { dataView: { optionToContent: dataView.optionToContent } } },
  series: [
    {
      type: "line",
      tooltip: { formatter: tooltip.formatter },
      data: [1],
    },
  ],
});
const useNarrowedRender = () => {
  const axis = useChartTooltip<CallbackDataParams[]>((params) => params.length);
  const view = useChartDataView<ComposeOption<LineSeriesOption>>((option) =>
    Array.isArray(option.series) ? option.series.length : 0,
  );
  const option: EChartsOption = {
    tooltip: { formatter: axis.formatter },
    toolbox: { feature: { dataView: { optionToContent: view.optionToContent } } },
  };
  return option;
};

describe("public API types", () => {
  it("exposes the intended runtime API from the package root", () => {
    expect(Object.keys(publicApi).sort()).toEqual([
      "EChart",
      "EChartsProvider",
      "isBuiltinTheme",
      "isKnownTheme",
      "mergeRefs",
      "registerCustomTheme",
      "useEcharts",
      "useLazyInit",
    ]);
    expect(publicTypeExportsAreReachable).toBe(true);
  });

  it("keeps axis-break actions separate from events", () => {
    expect(axisBreakEventIsPresent).toBe(true);
    expect(axisBreakActionsAreNotEvents).toBe(true);
  });

  it("defaults to EChartsOption and narrows through the type argument", () => {
    expect(defaultOptionIsFull).toBe(true);
    expect(setOptionFollowsTheOption).toBe(true);
    expect(lineOnly.option.series).toHaveLength(1);
    expect(pieIsRejected.option.series).toHaveLength(1);
  });

  it("returns only the instance and the tracked imperative calls", () => {
    expect(returnKeys).toBe(true);
  });

  it("infers payload types for documented events", () => {
    expect(Object.keys(typedEvents)).toHaveLength(11);
    expect(Object.keys(zrPayloadsAreNotAllPointerEvents)).toHaveLength(3);
  });

  it("types the portal callbacks as ECharts declares them", () => {
    expect(portalCallbacksFitTheOption).toBeTypeOf("function");
    expect(useNarrowedRender).toBeTypeOf("function");
  });
});
