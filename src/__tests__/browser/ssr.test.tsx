/**
 * Browser smoke test: `<EChart ssr>` hydrating over server-rendered SVG.
 * Real React hydration decides whether the server's markup is kept and whether
 * a mismatch is reported; real ECharts decides what ends up in the container
 * once the live chart takes over.
 *
 * Smoke-level: no hydration error, the placeholder is visible until init, and
 * exactly one chart surface remains afterwards.
 */
import { describe, it, expect, vi } from "vite-plus/test";
import { act, waitFor } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import * as echarts from "echarts/core";
import { BarChart } from "echarts/charts";
import { GridComponent } from "echarts/components";
import { CanvasRenderer, SVGRenderer } from "echarts/renderers";
import { EChart } from "../../components/EChart";
import { renderChartToSVGString } from "../../utils/render-svg";
import type { EChartsOption } from "echarts";
import type { EChartHandle } from "../../types";

echarts.use([BarChart, GridComponent, CanvasRenderer, SVGRenderer]);

const option: EChartsOption = {
  animation: false,
  xAxis: { type: "category", data: ["a", "b", "c"] },
  yAxis: { type: "value" },
  series: [{ type: "bar", data: [1, 2, 3] }],
};
const size = { width: 300, height: 200 };

/** A container holding what the server would have sent for `<EChart ssr>`. */
function serverRendered() {
  const container = document.createElement("div");
  container.innerHTML = `<div style="width:300px;height:200px">${renderChartToSVGString(option, size)}</div>`;
  document.body.appendChild(container);
  return container;
}

describe("<EChart ssr> hydration in real browser", () => {
  it.each(["canvas", "svg"] as const)(
    "replaces the server's SVG with the live %s chart, without a hydration error",
    async (renderer) => {
      const errorSpy = vi.spyOn(console, "error");
      const container = serverRendered();
      const chartElement = container.firstElementChild!;
      expect(chartElement.querySelectorAll("svg")).toHaveLength(1);
      const handle: { current: EChartHandle | null } = { current: null };

      let root!: ReturnType<typeof hydrateRoot>;
      await act(async () => {
        root = hydrateRoot(
          container,
          <EChart ref={handle} option={option} ssr={size} renderer={renderer} style={size} />,
        );
      });
      await waitFor(() => expect(handle.current?.instance).toBeDefined());

      // Hydrated in place, and a single chart surface is left in it.
      expect(container.firstElementChild).toBe(chartElement);
      expect(chartElement.querySelectorAll("svg")).toHaveLength(renderer === "svg" ? 1 : 0);
      expect(chartElement.querySelectorAll("canvas")).toHaveLength(renderer === "svg" ? 0 : 1);
      expect(handle.current!.instance!.getWidth()).toBe(300);
      expect(errorSpy).not.toHaveBeenCalled();

      await act(async () => root.unmount());
      container.remove();
      errorSpy.mockRestore();
    },
  );

  it("keeps showing the server's SVG while a lazy chart is off screen", async () => {
    const errorSpy = vi.spyOn(console, "error");
    const spacer = document.createElement("div");
    spacer.style.height = "300vh";
    document.body.appendChild(spacer);
    const container = serverRendered();
    const handle: { current: EChartHandle | null } = { current: null };

    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(
        container,
        <EChart ref={handle} option={option} ssr={size} lazyInit style={size} />,
      );
    });
    await new Promise((resolve) => setTimeout(resolve, 200));

    expect(handle.current?.instance).toBeUndefined();
    expect(container.querySelectorAll("svg")).toHaveLength(1);

    container.scrollIntoView();
    await waitFor(() => expect(handle.current?.instance).toBeDefined());
    expect(container.querySelectorAll("svg")).toHaveLength(0);
    expect(container.querySelectorAll("canvas")).toHaveLength(1);
    expect(errorSpy).not.toHaveBeenCalled();

    await act(async () => root.unmount());
    container.remove();
    spacer.remove();
    window.scrollTo(0, 0);
    errorSpy.mockRestore();
  });
});
