/**
 * Browser integration test: visibility-resume resize.
 *
 * Headless Chromium does not expose a reliable native tab-background switch,
 * so the read-only visibility state is shadowed on this document while the
 * actual event delivery, React hook, coordinator, cache and ECharts instance
 * all run in Chromium. This verifies the complete application-level resync
 * path without relying on a synthetic DOM implementation.
 */
import { render } from "@testing-library/react";
import { LineChart } from "echarts/charts";
import { GridComponent } from "echarts/components";
import * as echarts from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import { describe, expect, it, vi } from "vite-plus/test";
import { useEcharts } from "../../hooks/use-echarts";
import type { UseEchartsReturn } from "../../types";

echarts.use([LineChart, GridComponent, CanvasRenderer]);

function VisibilityChart({ chartRef }: { chartRef: { current: UseEchartsReturn | null } }) {
  const chart = useEcharts({
    autoResize: true,
    option: {
      xAxis: { type: "category", data: ["a", "b", "c"] },
      yAxis: { type: "value" },
      series: [{ type: "line", data: [1, 2, 3] }],
    },
  });
  chartRef.current = chart;

  return <div ref={chart.ref} style={{ width: "400px", height: "300px" }} />;
}

describe("visibilitychange resync in real browser", () => {
  it("takes the size the container got in the background when the document returns to the foreground", async () => {
    const chartRef: { current: UseEchartsReturn | null } = { current: null };
    const { unmount } = render(<VisibilityChart chartRef={chartRef} />);
    const ownHiddenDescriptor = Object.getOwnPropertyDescriptor(document, "hidden");
    let hidden = true;

    try {
      const deadline = Date.now() + 2000;
      while (!chartRef.current?.instance && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }

      const instance = chartRef.current?.instance;
      expect(instance).toBeDefined();
      if (!instance) throw new Error("ECharts instance did not initialize");

      // Let the observer's initial report, and the frame it queues, pass.
      await new Promise((resolve) => setTimeout(resolve, 150));

      Object.defineProperty(document, "hidden", {
        configurable: true,
        get: () => hidden,
      });

      const resizeSpy = vi.spyOn(instance, "resize");
      // A background tab gets no animation frames, so the resize the observer
      // queues there never runs.
      const frames = vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 0);
      try {
        document.dispatchEvent(new Event("visibilitychange"));
        expect(resizeSpy).not.toHaveBeenCalled();

        // The container changes size in the background.
        instance.getDom().style.width = "500px";
        await vi.waitFor(() => expect(frames).toHaveBeenCalled());
        expect(resizeSpy).not.toHaveBeenCalled();
        expect(instance.getWidth()).toBe(400);

        hidden = false;
        document.dispatchEvent(new Event("visibilitychange"));
        expect(resizeSpy).toHaveBeenCalledTimes(1);
        expect(instance.getWidth()).toBe(500);

        // Back in the foreground with nothing changed: nothing to resize.
        document.dispatchEvent(new Event("visibilitychange"));
        expect(resizeSpy).toHaveBeenCalledTimes(1);
      } finally {
        frames.mockRestore();
        resizeSpy.mockRestore();
      }
    } finally {
      try {
        unmount();
      } finally {
        if (ownHiddenDescriptor) {
          Object.defineProperty(document, "hidden", ownHiddenDescriptor);
        } else {
          delete (document as unknown as { hidden?: boolean }).hidden;
        }
      }
    }
  });
});
