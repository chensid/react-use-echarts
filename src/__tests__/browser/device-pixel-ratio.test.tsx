/**
 * Browser smoke test: `followDevicePixelRatio` against real ECharts.
 * zrender reads `window.devicePixelRatio` once, when its module loads, so only
 * a real instance shows whether a chart recreated after a ratio change is
 * drawn at the new ratio.
 *
 * The change itself is simulated: `window.devicePixelRatio` is stubbed and the
 * `resolution` media query's listener is called by hand (Chromium does not
 * dispatch that event inside the test iframe when the ratio is emulated).
 *
 * Smoke-level: a new instance exists, reports the new ratio and has a canvas
 * with that many device pixels.
 */
import { describe, it, expect, vi, afterEach } from "vite-plus/test";
import { act, render, waitFor } from "@testing-library/react";
import * as echarts from "echarts/core";
import { LineChart } from "echarts/charts";
import { GridComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { useEcharts } from "../../hooks/use-echarts";
import type { EChartsOption } from "echarts";
import type { UseEchartsOptions, UseEchartsReturn } from "../../types";

echarts.use([LineChart, GridComponent, CanvasRenderer]);

type ChartRef = { current: UseEchartsReturn | null };

const option: EChartsOption = {
  animation: false,
  xAxis: { type: "category", data: ["a", "b", "c"] },
  yAxis: { type: "value" },
  series: [{ type: "line", data: [1, 2, 3] }],
};

function Chart({
  chartRef,
  follow,
  initOpts,
}: {
  chartRef: ChartRef;
  follow: boolean;
  initOpts?: UseEchartsOptions["initOpts"];
}) {
  const chart = useEcharts({ option, followDevicePixelRatio: follow, initOpts });
  chartRef.current = chart;
  return <div ref={chart.ref} data-testid="chart" style={{ width: "400px", height: "300px" }} />;
}

/** Stub the ratio and the `resolution` queries; `change()` moves to a new ratio and reports it. */
function mockPixelRatio(initial: number) {
  const listeners = new Set<() => void>();
  vi.stubGlobal("devicePixelRatio", initial);
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
  }));
  return {
    listenerCount: () => listeners.size,
    change(ratio: number) {
      vi.stubGlobal("devicePixelRatio", ratio);
      // A snapshot: the hook re-arms its listener while it is being called.
      const current = Array.from(listeners);
      for (const listener of current) listener();
    },
  };
}

describe("followDevicePixelRatio in real browser", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("recreates the chart at the new ratio", async () => {
    const ratio = mockPixelRatio(1);
    const chartRef: ChartRef = { current: null };
    const { getByTestId, unmount } = render(<Chart chartRef={chartRef} follow />);
    await waitFor(() => expect(chartRef.current?.instance).toBeDefined());
    const first = chartRef.current!.instance!;
    expect(first.getDevicePixelRatio()).toBe(1);
    expect(getByTestId("chart").querySelector("canvas")!.width).toBe(400);

    act(() => ratio.change(2));

    await waitFor(() => expect(chartRef.current?.instance).not.toBe(first));
    await waitFor(() => expect(chartRef.current?.instance).toBeDefined());
    const second = chartRef.current!.instance!;
    expect(first.isDisposed()).toBe(true);
    expect(second.getDevicePixelRatio()).toBe(2);
    // 400 CSS pixels wide, drawn with twice as many device pixels.
    expect(getByTestId("chart").querySelector("canvas")!.width).toBe(800);

    unmount();
  });

  it("still follows when initOpts spells out devicePixelRatio: undefined", async () => {
    const ratio = mockPixelRatio(1);
    const chartRef: ChartRef = { current: null };
    const initOpts = { devicePixelRatio: undefined };
    const { getByTestId, unmount } = render(
      <Chart chartRef={chartRef} follow initOpts={initOpts} />,
    );
    await waitFor(() => expect(chartRef.current?.instance).toBeDefined());
    const first = chartRef.current!.instance!;

    act(() => ratio.change(2));

    await waitFor(() => expect(chartRef.current?.instance).not.toBe(first));
    await waitFor(() => expect(chartRef.current?.instance).toBeDefined());
    expect(chartRef.current!.instance!.getDevicePixelRatio()).toBe(2);
    expect(getByTestId("chart").querySelector("canvas")!.width).toBe(800);
    unmount();
  });

  it("uses an explicit initOpts.devicePixelRatio as it is, and does not follow", async () => {
    const ratio = mockPixelRatio(1);
    const chartRef: ChartRef = { current: null };
    const initOpts = { devicePixelRatio: 3 };
    const { unmount } = render(<Chart chartRef={chartRef} follow initOpts={initOpts} />);
    await waitFor(() => expect(chartRef.current?.instance).toBeDefined());
    const first = chartRef.current!.instance!;
    expect(first.getDevicePixelRatio()).toBe(3);
    expect(ratio.listenerCount()).toBe(0);
    unmount();
  });

  it("keeps the instance, and its ratio, when the chart does not follow", async () => {
    const ratio = mockPixelRatio(1);
    const chartRef: ChartRef = { current: null };
    const { unmount } = render(<Chart chartRef={chartRef} follow={false} />);
    await waitFor(() => expect(chartRef.current?.instance).toBeDefined());
    const first = chartRef.current!.instance!;
    expect(ratio.listenerCount()).toBe(0);

    act(() => ratio.change(2));

    expect(chartRef.current!.instance).toBe(first);
    expect(first.isDisposed()).toBeFalsy();
    unmount();
  });
});
