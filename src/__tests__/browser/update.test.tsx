/**
 * Browser smoke test: declarative option updates against real ECharts.
 * The unit project only sees the flags passed to a mocked `setOption`; whether
 * those flags make the chart show exactly the new option — and leave
 * interaction state alone when nothing was removed — takes a real instance.
 *
 * Smoke-level: reads the resulting model back through `getOption()`.
 */
import { describe, it, expect } from "vite-plus/test";
import { render, waitFor } from "@testing-library/react";
import * as echarts from "echarts/core";
import { BarChart, LineChart } from "echarts/charts";
import { DataZoomComponent, GridComponent, TitleComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { useEcharts } from "../../hooks/use-echarts";
import type { EChartsOption } from "echarts";
import type { UseEchartsReturn } from "../../types";

echarts.use([
  BarChart,
  LineChart,
  DataZoomComponent,
  GridComponent,
  TitleComponent,
  CanvasRenderer,
]);

type ChartRef = { current: UseEchartsReturn | null };

function Chart({ chartRef, option }: { chartRef: ChartRef; option: EChartsOption }) {
  const chart = useEcharts({ option });
  chartRef.current = chart;
  return <div ref={chart.ref} style={{ width: "400px", height: "300px" }} />;
}

const axes: EChartsOption = {
  animation: false,
  xAxis: { type: "category", data: ["a", "b", "c", "d", "e"] },
  yAxis: { type: "value" },
};

async function mount(option: EChartsOption) {
  const chartRef: ChartRef = { current: null };
  const view = render(<Chart chartRef={chartRef} option={option} />);
  await waitFor(() => expect(chartRef.current?.instance).toBeDefined());
  const instance = chartRef.current!.instance!;
  const update = (next: EChartsOption) =>
    view.rerender(<Chart chartRef={chartRef} option={next} />);
  const current = () => instance.getOption() as Record<string, unknown[] | undefined>;
  return { instance, update, current, ...view };
}

describe("declarative option updates in real browser", () => {
  it("removes a series that left the option", async () => {
    const { current, update, unmount } = await mount({
      ...axes,
      series: [
        { type: "line", data: [1, 2, 3, 4, 5] },
        { type: "bar", data: [5, 4, 3, 2, 1] },
      ],
    });
    expect(current().series).toHaveLength(2);

    update({ ...axes, series: [{ type: "line", data: [1, 2, 3, 4, 5] }] });

    await waitFor(() => expect(current().series).toHaveLength(1));
    expect((current().series![0] as { type: string }).type).toBe("line");
    unmount();
  });

  it("keeps the zoom range when a series is removed", async () => {
    // Passes only if the removal went through `replaceMerge` for the series
    // alone: a `notMerge` reset would also reset the dataZoom component. That
    // in turn needs the real `ComponentModel.hasClass` to know "series".
    const dataZoom: EChartsOption["dataZoom"] = [{ type: "inside" }];
    const { instance, current, update, unmount } = await mount({
      ...axes,
      dataZoom,
      series: [
        { name: "a", type: "line", data: [1, 2, 3, 4, 5] },
        { name: "b", type: "bar", data: [5, 4, 3, 2, 1] },
        { name: "c", type: "line", data: [2, 2, 2, 2, 2] },
      ],
    });
    instance.dispatchAction({ type: "dataZoom", start: 20, end: 60 });

    // From the middle: the remaining series are matched by position.
    update({
      ...axes,
      dataZoom,
      series: [
        { name: "a", type: "line", data: [1, 2, 3, 4, 5] },
        { name: "c", type: "line", data: [2, 2, 2, 2, 2] },
      ],
    });

    await waitFor(() => expect(current().series).toHaveLength(2));
    expect((current().series as Array<{ name: string }>).map((s) => s.name)).toEqual(["a", "c"]);
    const zoom = current().dataZoom![0] as { start: number; end: number };
    expect(zoom.start).toBeCloseTo(20);
    expect(zoom.end).toBeCloseTo(60);
    unmount();
  });

  it("rebuilds, with the series at their new positions, when an id'd series leaves the middle", async () => {
    const { instance, current, update, unmount } = await mount({
      ...axes,
      series: [
        { id: "a", type: "line", data: [1, 2, 3, 4, 5] },
        { id: "b", type: "bar", data: [5, 4, 3, 2, 1] },
        { id: "c", type: "line", data: [2, 2, 2, 2, 2] },
      ],
    });

    update({
      ...axes,
      series: [
        { id: "a", type: "line", data: [1, 2, 3, 4, 5] },
        { id: "c", type: "line", data: [2, 2, 2, 2, 2] },
      ],
    });

    await waitFor(() => expect(current().series).toHaveLength(2));
    // No hole at index 1: `seriesIndex: 1` addresses "c".
    expect((current().series as Array<{ id: string }>).map((s) => s.id)).toEqual(["a", "c"]);
    expect(instance.getOption().series).toHaveLength(2);
    unmount();
  });

  it("removes a component that left the option", async () => {
    const series: EChartsOption["series"] = [{ type: "line", data: [1, 2, 3, 4, 5] }];
    const { current, update, unmount } = await mount({ ...axes, title: { text: "Sales" }, series });
    expect(current().title).toHaveLength(1);

    update({ ...axes, series });

    await waitFor(() => expect(current().title).toHaveLength(0));
    unmount();
  });

  it("goes back to the defaults for a top-level setting that left the option", async () => {
    const series: EChartsOption["series"] = [{ type: "line", data: [1, 2, 3, 4, 5] }];
    const { current, update, unmount } = await mount({ ...axes, series });
    const defaultPalette = current().color;

    update({ ...axes, color: ["#123456"], series });
    await waitFor(() => expect(current().color).toEqual(["#123456"]));

    update({ ...axes, series });
    await waitFor(() => expect(current().color).toEqual(defaultPalette));
    unmount();
  });

  it("keeps the zoom range when only data changes", async () => {
    const withData = (data: number[]): EChartsOption => ({
      ...axes,
      dataZoom: [{ type: "inside" }],
      series: [{ type: "line", data }],
    });
    const { instance, current, update, unmount } = await mount(withData([1, 2, 3, 4, 5]));
    instance.dispatchAction({ type: "dataZoom", start: 20, end: 60 });

    update(withData([5, 4, 3, 2, 1]));

    await waitFor(() =>
      expect((current().series![0] as { data: number[] }).data).toEqual([5, 4, 3, 2, 1]),
    );
    const zoom = current().dataZoom![0] as { start: number; end: number };
    expect(zoom.start).toBeCloseTo(20);
    expect(zoom.end).toBeCloseTo(60);
    unmount();
  });
});
