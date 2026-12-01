/**
 * Browser smoke test: ResizeObserver-driven auto-resize.
 * happy-dom doesn't run a real layout, so its ResizeObserver mock can't observe
 * actual size changes. Real chromium does — this verifies the RAF-throttled
 * resize loop is wired up end-to-end.
 *
 * Smoke-level: width changes are observable on the ECharts instance after a
 * container resize. Does NOT assert exact frame coalescing counts.
 */
import { describe, it, expect, vi } from "vite-plus/test";
import { render, waitFor } from "@testing-library/react";
import * as echarts from "echarts/core";
import { LineChart } from "echarts/charts";
import { GridComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { useEcharts } from "../../hooks/use-echarts";
import type { UseEchartsReturn } from "../../types";

// The library is fully modular and does not auto-register anything —
// register just what this test renders.
echarts.use([LineChart, GridComponent, CanvasRenderer]);

function ThrottledChart({
  chartRef,
  width,
  onResize,
}: {
  chartRef: { current: UseEchartsReturn | null };
  width: number;
  onResize: () => void;
}) {
  const chart = useEcharts({
    option: { series: [] },
    autoResize: { throttle: 100, onResize },
  });
  chartRef.current = chart;
  return <div ref={chart.ref} style={{ width: `${width}px`, height: "300px" }} />;
}

function ResizableChart({
  chartRef,
  width,
}: {
  chartRef: { current: UseEchartsReturn | null };
  width: number;
}) {
  const chart = useEcharts({
    option: {
      xAxis: { type: "category", data: ["a", "b", "c"] },
      yAxis: { type: "value" },
      series: [{ type: "line", data: [1, 2, 3] }],
    },
  });
  chartRef.current = chart;

  return (
    <div ref={chart.ref} style={{ width: `${width}px`, height: "300px" }} data-testid="chart" />
  );
}

function AnimatedChart({ onResize, onFinished }: { onResize: () => void; onFinished: () => void }) {
  const chart = useEcharts({
    // Default animation: the line is revealed over one second.
    option: {
      xAxis: { type: "category", data: ["a", "b", "c"] },
      yAxis: { type: "value" },
      series: [{ type: "line", data: [1, 2, 3] }],
    },
    autoResize: { onResize },
    onEvents: { finished: onFinished },
  });
  return <div ref={chart.ref} style={{ width: "400px", height: "300px" }} />;
}

describe("resize observer in real browser", () => {
  it("lets the entry animation run: the observer's first report is not a resize", async () => {
    const onResize = vi.fn();
    const onFinished = vi.fn();
    const { unmount } = render(<AnimatedChart onResize={onResize} onFinished={onFinished} />);

    // An observer reports once right after observe(). ECharts' resize() redraws
    // without animation, so resizing for that report ends the entry animation
    // (`finished` then fires within a few frames instead of after a second).
    await new Promise((r) => setTimeout(r, 400));
    expect(onResize).not.toHaveBeenCalled();
    expect(onFinished).not.toHaveBeenCalled();

    await waitFor(() => expect(onFinished).toHaveBeenCalledTimes(1), { timeout: 3000 });
    expect(onResize).not.toHaveBeenCalled();

    unmount();
  });

  it("auto-resizes the chart when the container width changes", async () => {
    const chartRef: { current: UseEchartsReturn | null } = { current: null };
    const { rerender, unmount } = render(<ResizableChart chartRef={chartRef} width={400} />);

    // Wait for initial layout + ECharts instance to register the starting width.
    let initialWidth = 0;
    const initialDeadline = Date.now() + 2000;
    while (Date.now() < initialDeadline) {
      const w = chartRef.current?.instance?.getWidth();
      if (typeof w === "number" && w > 0) {
        initialWidth = w;
        break;
      }
      await new Promise((r) => setTimeout(r, 50));
    }
    expect(initialWidth).toBeGreaterThan(0);

    // Resize the container; ResizeObserver fires, RAF-throttled callback
    // calls instance.resize().
    rerender(<ResizableChart chartRef={chartRef} width={800} />);

    // Poll until the chart instance's reported width reflects the change.
    const deadline = Date.now() + 2000;
    let finalWidth = initialWidth;
    while (Date.now() < deadline) {
      const w = chartRef.current?.instance?.getWidth() ?? 0;
      if (w !== initialWidth) {
        finalWidth = w;
        break;
      }
      await new Promise((r) => setTimeout(r, 50));
    }

    expect(finalWidth).not.toBe(initialWidth);
    expect(finalWidth).toBeGreaterThan(initialWidth);

    unmount();
  });

  it("reports each throttled resize through onResize, after the chart took the new size", async () => {
    const chartRef: { current: UseEchartsReturn | null } = { current: null };
    const widths: number[] = [];
    const onResize = () => widths.push(chartRef.current!.instance!.getWidth());
    const { rerender, unmount } = render(
      <ThrottledChart chartRef={chartRef} width={400} onResize={onResize} />,
    );
    await waitFor(() => expect(chartRef.current?.instance).toBeDefined());
    // The observer's initial report settles first.
    await new Promise((r) => setTimeout(r, 250));
    widths.length = 0;

    // Two changes inside one interval: one resize, at the final size.
    rerender(<ThrottledChart chartRef={chartRef} width={500} onResize={onResize} />);
    await new Promise((r) => setTimeout(r, 30));
    rerender(<ThrottledChart chartRef={chartRef} width={600} onResize={onResize} />);

    await waitFor(() => expect(widths.at(-1)).toBe(600));
    expect(widths).toEqual([600]);

    unmount();
  });
});
