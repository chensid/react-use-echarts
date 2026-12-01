/**
 * Browser smoke test: a chart inside a Suspense boundary that suspends again.
 * React then hides the already-shown content (inline `display: none`) and
 * disconnects its layout effects — but, unlike `<Activity>`, not its passive
 * effects — so the instance is released without the usual settle step.
 *
 * Smoke-level: the instance survives suspend → resolve, and is disposed when
 * the boundary goes away while suspended.
 */
import { describe, it, expect } from "vite-plus/test";
import { act, render, waitFor } from "@testing-library/react";
import { Suspense, use } from "react";
import * as echarts from "echarts/core";
import { LineChart } from "echarts/charts";
import { DataZoomComponent, GridComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import type { EChartsOption } from "echarts";
import { useEcharts } from "../../hooks/use-echarts";
import type { UseEchartsReturn } from "../../types";

echarts.use([LineChart, DataZoomComponent, GridComponent, CanvasRenderer]);

type ChartRef = { current: UseEchartsReturn | null };

const option: EChartsOption = {
  animation: false,
  xAxis: { type: "category", data: ["a", "b", "c", "d", "e"] },
  yAxis: { type: "value" },
  dataZoom: [{ type: "inside" }],
  series: [{ type: "line", data: [1, 2, 3, 4, 5] }],
};

const resizes: number[] = [];

function Chart({ chartRef }: { chartRef: ChartRef }) {
  const chart = useEcharts({
    option,
    autoResize: { onResize: () => resizes.push(chartRef.current!.instance?.getWidth() ?? -1) },
  });
  chartRef.current = chart;
  // A percentage width: nothing to measure while the boundary hides the chart.
  return (
    <div style={{ width: "400px" }}>
      <div ref={chart.ref} data-testid="chart" style={{ width: "100%", height: "300px" }} />
    </div>
  );
}

function Data({ resource }: { resource: Promise<string> }) {
  return <span data-testid="data">{use(resource)}</span>;
}

function Page({ chartRef, resource }: { chartRef: ChartRef; resource: Promise<string> }) {
  return (
    <Suspense fallback={<p data-testid="fallback">loading</p>}>
      <Chart chartRef={chartRef} />
      <Data resource={resource} />
    </Suspense>
  );
}

// The boundary is driven through the `resource` prop: a pending promise
// suspends it, a settled one reveals it again.
const pending = () => new Promise<string>(() => {});
const settled = (value: string) => Promise.resolve(value);

async function mountZoomed() {
  const chartRef: ChartRef = { current: null };
  const view = render(<Page chartRef={chartRef} resource={pending()} />);
  await act(async () => view.rerender(<Page chartRef={chartRef} resource={settled("one")} />));
  await waitFor(() => expect(chartRef.current?.instance).toBeDefined());
  const instance = chartRef.current!.instance!;
  instance.dispatchAction({ type: "dataZoom", start: 20, end: 60 });
  const show = (resource: Promise<string>) =>
    act(async () => view.rerender(<Page chartRef={chartRef} resource={resource} />));
  return { chartRef, instance, show, ...view };
}

describe("re-suspending Suspense boundary in real browser", () => {
  it("keeps the instance and its zoom range across suspend and resolve", async () => {
    const { chartRef, instance, show, getByTestId, queryByTestId, unmount } = await mountZoomed();
    const element = getByTestId("chart");
    const canvas = element.querySelector("canvas");

    // A plain (non-transition) update that suspends: the shown content is hidden.
    await show(pending());
    await waitFor(() => expect(queryByTestId("fallback")).not.toBeNull());
    // React hides the boundary's top-level nodes; the chart is inside one.
    expect(element.parentElement!.style.display).toBe("none");
    expect(element.offsetWidth).toBe(0);
    expect(instance.isDisposed()).toBeFalsy();

    await show(settled("two"));
    await waitFor(() => expect(getByTestId("data").textContent).toBe("two"));
    await waitFor(() => expect(chartRef.current?.instance).toBe(instance));

    expect(getByTestId("chart")).toBe(element);
    expect(element.querySelector("canvas")).toBe(canvas);
    expect(instance.isDisposed()).toBeFalsy();
    const zoom = (instance.getOption() as { dataZoom: Array<{ start: number; end: number }> })
      .dataZoom[0]!;
    expect(zoom.start).toBeCloseTo(20);
    expect(zoom.end).toBeCloseTo(60);

    unmount();
    expect(instance.isDisposed()).toBe(true);
  });

  it("leaves the chart's size alone while hidden and takes a new size after the reveal", async () => {
    const { instance, show, queryByTestId, getByTestId, unmount } = await mountZoomed();
    await waitFor(() => expect(instance.getWidth()).toBe(400));
    // Let the observer's initial report pass.
    await new Promise((r) => setTimeout(r, 150));
    resizes.length = 0;

    await show(pending());
    await waitFor(() => expect(queryByTestId("fallback")).not.toBeNull());
    // Long enough for the observer to report the hidden container.
    await new Promise((r) => setTimeout(r, 150));
    expect(resizes).toEqual([]);
    expect(instance.getWidth()).toBe(400);

    // Revealed at the size it had: the observer reports, nothing to resize.
    await show(settled("two"));
    await waitFor(() => expect(getByTestId("data").textContent).toBe("two"));
    await new Promise((r) => setTimeout(r, 150));
    expect(resizes).toEqual([]);
    expect(instance.getWidth()).toBe(400);

    // The container changes size while hidden: the reveal picks it up.
    await show(pending());
    await waitFor(() => expect(queryByTestId("fallback")).not.toBeNull());
    getByTestId("chart").parentElement!.style.width = "500px";
    await new Promise((r) => setTimeout(r, 150));
    expect(resizes).toEqual([]);
    expect(instance.getWidth()).toBe(400);

    await show(settled("three"));
    await waitFor(() => expect(getByTestId("data").textContent).toBe("three"));
    await waitFor(() => expect(resizes).toEqual([500]));
    expect(instance.getWidth()).toBe(500);
    unmount();
  });

  it("disposes the chart when the boundary is removed while suspended", async () => {
    const { instance, show, queryByTestId, unmount } = await mountZoomed();

    await show(pending());
    await waitFor(() => expect(queryByTestId("fallback")).not.toBeNull());
    expect(instance.isDisposed()).toBeFalsy();

    unmount();

    await waitFor(() => expect(instance.isDisposed()).toBe(true));
  });
});
