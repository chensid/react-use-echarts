/**
 * Browser smoke test: `<Activity>` keep-alive against real React + ECharts.
 * Whether a hidden chart keeps its instance hinges on what the DOM looks like
 * while React runs effect cleanups, which only a real browser commit shows.
 *
 * Smoke-level: the instance (and its zoom range) survives hide → show, and is
 * disposed once the chart is really gone.
 */
import { describe, it, expect } from "vite-plus/test";
import { render, waitFor } from "@testing-library/react";
import { Activity, StrictMode, useState } from "react";
import { createPortal } from "react-dom";
import * as echarts from "echarts/core";
import { LineChart } from "echarts/charts";
import { DataZoomComponent, GridComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { useEcharts } from "../../hooks/use-echarts";
import type { EChartsOption } from "echarts";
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

function Chart({ chartRef }: { chartRef: ChartRef }) {
  const chart = useEcharts({ option });
  chartRef.current = chart;
  return <div ref={chart.ref} data-testid="chart" style={{ width: "400px", height: "300px" }} />;
}

function Tabs({ chartRef, visible }: { chartRef: ChartRef; visible: boolean }) {
  return (
    <Activity mode={visible ? "visible" : "hidden"}>
      <Chart chartRef={chartRef} />
    </Activity>
  );
}

async function mountZoomed(strict = false) {
  const chartRef: ChartRef = { current: null };
  const ui = (visible: boolean) =>
    strict ? (
      <StrictMode>
        <Tabs chartRef={chartRef} visible={visible} />
      </StrictMode>
    ) : (
      <Tabs chartRef={chartRef} visible={visible} />
    );
  const view = render(ui(true));
  await waitFor(() => expect(chartRef.current?.instance).toBeDefined());
  const instance = chartRef.current!.instance!;
  instance.dispatchAction({ type: "dataZoom", start: 20, end: 60 });
  const zoom = () =>
    (instance.getOption() as { dataZoom: Array<{ start: number; end: number }> }).dataZoom[0]!;
  return { chartRef, instance, zoom, ui, ...view };
}

describe("Activity keep-alive in real browser", () => {
  it.each([
    ["", false],
    [" under StrictMode", true],
  ])("keeps the instance and its zoom range across hide and show%s", async (_name, strict) => {
    const { chartRef, instance, zoom, ui, rerender, getByTestId, unmount } =
      await mountZoomed(strict);
    const canvas = getByTestId("chart").querySelector("canvas");

    rerender(ui(false));
    expect(getComputedStyle(getByTestId("chart")).display).toBe("none");
    expect(instance.isDisposed()).toBeFalsy();
    await waitFor(() => expect(chartRef.current?.instance).toBeUndefined());

    rerender(ui(true));
    await waitFor(() => expect(chartRef.current?.instance).toBe(instance));

    expect(instance.isDisposed()).toBeFalsy();
    expect(getByTestId("chart").querySelector("canvas")).toBe(canvas);
    expect(zoom().start).toBeCloseTo(20);
    expect(zoom().end).toBeCloseTo(60);

    unmount();
    expect(instance.isDisposed()).toBe(true);
  });

  it("disposes a hidden chart once its boundary is removed", async () => {
    const { instance, ui, rerender, unmount } = await mountZoomed();

    rerender(ui(false));
    unmount();

    await waitFor(() => expect(instance.isDisposed()).toBe(true));
  });

  it("disposes on a real unmount", async () => {
    const { instance, unmount } = await mountZoomed();
    unmount();
    expect(instance.isDisposed()).toBe(true);
  });

  // A document-level MutationObserver sees nothing inside a shadow tree.
  describe("inside a shadow root", () => {
    async function mountInShadow() {
      const host = document.createElement("div");
      document.body.appendChild(host);
      const container = document.createElement("div");
      host.attachShadow({ mode: "open" }).appendChild(container);
      const chartRef: ChartRef = { current: null };
      const view = render(<Tabs chartRef={chartRef} visible />, { container });
      await waitFor(() => expect(chartRef.current?.instance).toBeDefined());
      const instance = chartRef.current!.instance!;
      const hide = () => view.rerender(<Tabs chartRef={chartRef} visible={false} />);
      return { host, instance, hide, ...view };
    }

    it("disposes a hidden chart when the React root is unmounted", async () => {
      const { host, instance, hide, unmount } = await mountInShadow();

      hide();
      expect(instance.isDisposed()).toBeFalsy();
      unmount();

      // Nothing else changes in the document from here on.
      await waitFor(() => expect(instance.isDisposed()).toBe(true));
      host.remove();
    });

    it("disposes a hidden chart when its shadow host is removed", async () => {
      const { host, instance, hide, unmount } = await mountInShadow();

      hide();
      host.remove();

      await waitFor(() => expect(instance.isDisposed()).toBe(true));
      unmount();
    });

    // React hides the host; the chart, portaled into its shadow root, has no
    // hidden ancestor *element* — only a hidden host. (React 19.3 also hides
    // the portal's own nodes, so here this passes either way; the host-only
    // case is pinned down in utils/instance-cache.test.ts and, on React
    // 19.2.0, in compat/react-19.2.)
    it("keeps a chart portaled into a shadow root whose host <Activity> hides", async () => {
      const chartRef: ChartRef = { current: null };
      function Shadowed({ visible }: { visible: boolean }) {
        const [root, setRoot] = useState<ShadowRoot | null>(null);
        return (
          <Activity mode={visible ? "visible" : "hidden"}>
            <section
              data-testid="host"
              ref={(host) => {
                if (host) setRoot(host.shadowRoot ?? host.attachShadow({ mode: "open" }));
              }}
            >
              {root && createPortal(<Chart chartRef={chartRef} />, root)}
            </section>
          </Activity>
        );
      }
      const { rerender, getByTestId, unmount } = render(<Shadowed visible />);
      await waitFor(() => expect(chartRef.current?.instance).toBeDefined());
      const instance = chartRef.current!.instance!;
      instance.dispatchAction({ type: "dataZoom", start: 20, end: 60 });

      rerender(<Shadowed visible={false} />);
      expect(getByTestId("host").style.display).toBe("none");
      await waitFor(() => expect(chartRef.current?.instance).toBeUndefined());
      expect(instance.isDisposed()).toBeFalsy();

      rerender(<Shadowed visible />);
      await waitFor(() => expect(chartRef.current?.instance).toBe(instance));
      const zoom = (instance.getOption() as { dataZoom: Array<{ start: number; end: number }> })
        .dataZoom[0]!;
      expect(zoom.start).toBeCloseTo(20);
      expect(zoom.end).toBeCloseTo(60);

      unmount();
      await waitFor(() => expect(instance.isDisposed()).toBe(true));
    });
  });
});
