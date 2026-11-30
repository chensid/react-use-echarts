/**
 * How the declarative `option` reaches `setOption`: the planned merge flags,
 * the opt-outs, and what imperative calls do to the next declarative update.
 */
import { describe, it, expect, vi, beforeEach } from "vite-plus/test";
import { act, renderHook } from "@testing-library/react";
import * as echarts from "echarts/core";
import type { EChartsOption, SetOptionOpts } from "echarts";
import { useEcharts } from "../../hooks/use-echarts";
import { clearInstanceCache } from "../../utils/instance-cache";
import { clearGroups } from "../../utils/connect";
import { __resetThemeStateForTesting__ } from "../../themes";
import { createMockInstance, MockResizeObserver, MockIntersectionObserver } from "../helpers";

vi.mock("echarts/core", async () => (await import("../helpers")).echartsCoreMock());

globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;
globalThis.IntersectionObserver =
  MockIntersectionObserver as unknown as typeof IntersectionObserver;

const twoSeries: EChartsOption = {
  title: { text: "Sales" },
  series: [
    { type: "line", data: [1, 2] },
    { type: "line", data: [3, 4] },
  ],
};
const oneSeries: EChartsOption = {
  title: { text: "Sales" },
  series: [{ type: "line", data: [1, 2] }],
};
const noTitle: EChartsOption = { series: [{ type: "line", data: [1, 2] }] };
const noAnimation: EChartsOption = { animation: false, series: [{ type: "line", data: [1, 2] }] };

interface Props {
  option: EChartsOption;
  setOptionOpts?: SetOptionOpts;
}

function mount(initial: Props, onError?: (error: unknown) => void) {
  const element = document.createElement("div");
  const instance = createMockInstance(element);
  (echarts.init as ReturnType<typeof vi.fn>).mockReturnValue(instance);
  const hook = renderHook((props: Props) => useEcharts({ ...props, onError }), {
    initialProps: initial,
  });
  act(() => {
    hook.result.current.ref(element);
  });
  return { instance, ...hook };
}

describe("declarative option updates", () => {
  beforeEach(() => {
    clearInstanceCache();
    clearGroups();
    __resetThemeStateForTesting__();
    vi.clearAllMocks();
  });

  it("applies the first option as a plain merge", () => {
    const { instance } = mount({ option: twoSeries });
    expect(instance.setOption).toHaveBeenCalledTimes(1);
    expect(instance.setOption).toHaveBeenCalledWith(twoSeries, undefined);
  });

  it("merges when the new option removes nothing", () => {
    const { instance, rerender } = mount({ option: oneSeries });
    rerender({ option: twoSeries });
    expect(instance.setOption).toHaveBeenLastCalledWith(twoSeries, undefined);
  });

  it("replaces the component types that lost items", () => {
    const { instance, rerender } = mount({ option: twoSeries });

    rerender({ option: oneSeries });
    expect(instance.setOption).toHaveBeenLastCalledWith(oneSeries, {
      notMerge: false,
      replaceMerge: ["series"],
    });

    rerender({ option: noTitle });
    expect(instance.setOption).toHaveBeenLastCalledWith(noTitle, {
      notMerge: false,
      replaceMerge: ["title"],
    });
  });

  it("resets when a merge could not remove what the option dropped", () => {
    const { instance, rerender } = mount({ option: noAnimation });
    rerender({ option: noTitle });
    expect(instance.setOption).toHaveBeenLastCalledWith(noTitle, { notMerge: true });
  });

  it("keeps the other declared setOptionOpts next to the planned flags", () => {
    const setOptionOpts = { lazyUpdate: true, silent: true };
    const { instance, rerender } = mount({ option: twoSeries, setOptionOpts });

    rerender({ option: oneSeries, setOptionOpts });

    expect(instance.setOption).toHaveBeenLastCalledWith(oneSeries, {
      lazyUpdate: true,
      silent: true,
      notMerge: false,
      replaceMerge: ["series"],
    });
  });

  it.each<[string, SetOptionOpts]>([
    ["notMerge: false", { notMerge: false }],
    ["notMerge: true", { notMerge: true }],
    ["replaceMerge", { replaceMerge: ["xAxis"] }],
  ])("passes setOptionOpts through untouched when it sets %s", (_name, setOptionOpts) => {
    const { instance, rerender } = mount({ option: twoSeries, setOptionOpts });

    rerender({ option: oneSeries, setOptionOpts });

    expect(instance.setOption).toHaveBeenLastCalledWith(oneSeries, setOptionOpts);
  });

  it("rebuilds once after hand-tuned flags are removed, then plans again", () => {
    const { instance, rerender } = mount({
      option: twoSeries,
      setOptionOpts: { notMerge: false },
    });

    // The hook did not track what the hand-tuned merges left on the chart.
    rerender({ option: twoSeries });
    expect(instance.setOption).toHaveBeenLastCalledWith(twoSeries, { notMerge: true });

    rerender({ option: oneSeries });
    expect(instance.setOption).toHaveBeenLastCalledWith(oneSeries, {
      notMerge: false,
      replaceMerge: ["series"],
    });
  });

  it("rebuilds after an imperative setOption, even when the shapes look alike", () => {
    const { instance, result, rerender } = mount({ option: oneSeries });
    act(() => {
      result.current.setOption({
        series: [
          { type: "bar", data: [9] },
          { type: "bar", data: [8] },
        ],
      });
    });

    const next: EChartsOption = { ...oneSeries };
    rerender({ option: next });

    expect(instance.setOption).toHaveBeenLastCalledWith(next, { notMerge: true });
  });

  it("rebuilds after appendData", () => {
    const { instance, result, rerender } = mount({ option: oneSeries });
    act(() => {
      result.current.appendData({ seriesIndex: 0, data: [5, 6] });
    });

    const next: EChartsOption = { ...oneSeries };
    rerender({ option: next });

    expect(instance.setOption).toHaveBeenLastCalledWith(next, { notMerge: true });
  });

  it("merges into the blank chart after clear", () => {
    const { instance, result, rerender } = mount({ option: twoSeries });
    act(() => {
      result.current.clear();
    });

    rerender({ option: oneSeries });

    // Nothing is left to remove, so the smaller option needs no replaceMerge.
    expect(instance.setOption).toHaveBeenLastCalledWith(oneSeries, undefined);
  });

  it("rebuilds after a clear that threw", () => {
    const onError = vi.fn();
    const { instance, result, rerender } = mount({ option: twoSeries }, onError);
    instance.clear.mockImplementation(() => {
      throw new Error("clear failed");
    });
    act(() => {
      result.current.clear();
    });
    expect(onError).toHaveBeenCalledTimes(1);

    rerender({ option: oneSeries });
    expect(instance.setOption).toHaveBeenLastCalledWith(oneSeries, { notMerge: true });
  });

  it("leaves imperative state alone on an unrelated re-render", () => {
    const { instance, result, rerender } = mount({ option: oneSeries });
    act(() => {
      result.current.setOption({ series: [{ type: "bar", data: [9] }] });
    });
    instance.setOption.mockClear();

    rerender({ option: oneSeries });

    expect(instance.setOption).not.toHaveBeenCalled();
  });

  it("rebuilds after a declarative setOption that threw", () => {
    const onError = vi.fn();
    const { instance, rerender } = mount({ option: twoSeries }, onError);
    instance.setOption.mockImplementationOnce(() => {
      throw new Error("bad option");
    });

    rerender({ option: oneSeries });
    expect(onError).toHaveBeenCalledTimes(1);

    // The failed call may have changed part of the model.
    const next: EChartsOption = { ...oneSeries };
    rerender({ option: next });
    expect(instance.setOption).toHaveBeenLastCalledWith(next, { notMerge: true });
  });

  it("merges, never resets, an option that drives graphics through $action", () => {
    const { instance, result, rerender } = mount({ option: twoSeries });
    act(() => {
      result.current.setOption({ series: [] });
    });

    const withAction: EChartsOption = {
      graphic: [{ type: "rect", id: "r", $action: "remove" }],
    };
    rerender({ option: withAction });

    expect(instance.setOption).toHaveBeenLastCalledWith(withAction, undefined);
  });

  it("rebuilds once the option stops using $action, if an update with it could not", () => {
    const graphic = [{ type: "rect" as const, id: "r", $action: "merge" as const }];
    const series = [{ type: "line" as const, data: [1] }];
    const { instance, rerender } = mount({ option: { animation: false, graphic, series } });

    // Dropping `animation` needs a rebuild; $action rules it out.
    const dropped: EChartsOption = { graphic, series };
    rerender({ option: dropped });
    expect(instance.setOption).toHaveBeenLastCalledWith(dropped, undefined);
    // Still owed while $action stays, whatever else changes.
    const more: EChartsOption = { graphic, series: [...series, ...series] };
    rerender({ option: more });
    expect(instance.setOption).toHaveBeenLastCalledWith(more, undefined);

    const plain: EChartsOption = { series: [...series, ...series] };
    rerender({ option: plain });
    expect(instance.setOption).toHaveBeenLastCalledWith(plain, { notMerge: true });

    // Paid: planning is back to normal.
    const next: EChartsOption = { series: [...series, ...series, ...series] };
    rerender({ option: next });
    expect(instance.setOption).toHaveBeenLastCalledWith(next, undefined);
  });

  it("owes the rebuild when $action meets a chart the hook no longer knows", () => {
    const { instance, result, rerender } = mount({ option: twoSeries });
    act(() => {
      result.current.setOption({ series: [] });
    });
    const withAction: EChartsOption = {
      graphic: [{ type: "rect", id: "r", $action: "remove" }],
    };
    rerender({ option: withAction });
    expect(instance.setOption).toHaveBeenLastCalledWith(withAction, undefined);

    rerender({ option: oneSeries });

    expect(instance.setOption).toHaveBeenLastCalledWith(oneSeries, { notMerge: true });
  });

  it("clears the owed rebuild on a theme switch, which rebuilds anyway", () => {
    const graphic = [{ type: "rect" as const, id: "r", $action: "merge" as const }];
    const hook = renderHook(
      (props: { option: EChartsOption; theme?: string }) => useEcharts(props),
      {
        initialProps: { option: { animation: false, graphic } } as {
          option: EChartsOption;
          theme?: string;
        },
      },
    );
    const element = document.createElement("div");
    const instance = createMockInstance(element);
    (echarts.init as ReturnType<typeof vi.fn>).mockReturnValue(instance);
    act(() => {
      hook.result.current.ref(element);
    });
    const dropped: EChartsOption = { graphic };
    hook.rerender({ option: dropped });
    hook.rerender({ option: dropped, theme: "dark" });
    expect(instance.setTheme).toHaveBeenCalledTimes(1);

    // Planned from the rebuilt chart: the graphic goes, nothing else is owed.
    const plain: EChartsOption = { series: [] };
    hook.rerender({ option: plain, theme: "dark" });

    expect(instance.setOption).toHaveBeenLastCalledWith(plain, {
      notMerge: false,
      replaceMerge: ["graphic"],
    });
  });

  it("hands a non-object option to ECharts without planning", () => {
    const onError = vi.fn();
    const { instance, rerender } = mount({ option: twoSeries }, onError);

    rerender({ option: null as unknown as EChartsOption });

    expect(instance.setOption).toHaveBeenLastCalledWith(null, undefined);
    expect(onError).not.toHaveBeenCalled();
  });

  it("reports an option the planner cannot read and skips the call", () => {
    const onError = vi.fn();
    const failure = new Error("getter threw");
    const { instance, rerender } = mount({ option: twoSeries }, onError);
    instance.setOption.mockClear();
    const hostile = {
      get series(): never {
        throw failure;
      },
    } as unknown as EChartsOption;

    rerender({ option: hostile });

    expect(onError).toHaveBeenCalledWith(failure);
    expect(instance.setOption).not.toHaveBeenCalled();
  });
});
