/**
 * `<EChart ssr>` in the browser: hydrating the server's markup and handing the
 * container over to ECharts. The server half lives in `server.test.tsx`.
 */
import { describe, it, expect, vi, beforeEach } from "vite-plus/test";
import { act, render } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import * as echarts from "echarts/core";
import { EChart } from "../../components/EChart";
import { clearInstanceCache } from "../../utils/instance-cache";
import { clearGroups } from "../../utils/connect";
import type { EChartProps } from "../../types";
import { createMockInstance, MockResizeObserver, MockIntersectionObserver } from "../helpers";

vi.mock("echarts/core", async () => (await import("../helpers")).echartsCoreMock());

globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;
globalThis.IntersectionObserver =
  MockIntersectionObserver as unknown as typeof IntersectionObserver;

const option: EChartProps["option"] = { series: [{ type: "line", data: [1, 2, 3] }] };
const size = { width: 300, height: 200 };
const init = echarts.init as ReturnType<typeof vi.fn>;
const SERVER_HTML =
  '<div data-testid="chart" style="width:100%;height:100%"><svg width="300" height="200"><path d="M0 0"></path></svg></div>';

describe("<EChart ssr> in the browser", () => {
  beforeEach(() => {
    clearInstanceCache();
    clearGroups();
    vi.clearAllMocks();
    document.body.replaceChildren();
  });

  it("hydrates over the server's SVG without a mismatch, then gives the container to ECharts", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const container = document.createElement("div");
    container.innerHTML = SERVER_HTML;
    document.body.appendChild(container);
    const chartElement = container.firstElementChild as HTMLElement;
    // What the container held at the moment ECharts took over.
    let childrenAtInit = -1;
    init.mockImplementation((element: HTMLElement) => {
      childrenAtInit = element.childNodes.length;
      return createMockInstance(element);
    });

    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(container, <EChart option={option} ssr={size} data-testid="chart" />);
    });

    expect(errorSpy).not.toHaveBeenCalled();
    // Same node: hydrated, not re-created.
    expect(container.firstElementChild).toBe(chartElement);
    expect(init).toHaveBeenCalledWith(chartElement, null, { renderer: "canvas" });
    // The placeholder was removed before init (the SVG painter would append).
    expect(childrenAtInit).toBe(0);

    await act(async () => root.unmount());
    errorSpy.mockRestore();
  });

  it("keeps the server's SVG in place while a lazy chart waits", async () => {
    class NeverIntersecting {
      observe = vi.fn();
      disconnect = vi.fn();
    }
    const original = globalThis.IntersectionObserver;
    globalThis.IntersectionObserver = NeverIntersecting as unknown as typeof IntersectionObserver;
    const container = document.createElement("div");
    container.innerHTML = SERVER_HTML;
    document.body.appendChild(container);

    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(
        container,
        <EChart option={option} ssr={size} lazyInit data-testid="chart" />,
      );
    });

    expect(init).not.toHaveBeenCalled();
    expect(container.querySelector("svg")).not.toBeNull();

    await act(async () => root.unmount());
    globalThis.IntersectionObserver = original;
  });

  it("renders an empty container on a client-only mount", () => {
    init.mockImplementation((element: HTMLElement) => createMockInstance(element));
    const { getByTestId } = render(<EChart option={option} ssr={size} data-testid="chart" />);

    expect(getByTestId("chart").innerHTML).toBe("");
    expect(init).toHaveBeenCalledTimes(1);
  });

  it("does not let React touch the container's content on later renders", () => {
    init.mockImplementation((element: HTMLElement) => {
      // Stand-in for what ECharts draws into its container.
      element.appendChild(document.createElement("canvas"));
      return createMockInstance(element);
    });
    const { getByTestId, rerender } = render(
      <EChart option={option} ssr={size} data-testid="chart" />,
    );
    const next: EChartProps["option"] = { series: [{ type: "line", data: [4, 5, 6] }] };

    rerender(<EChart option={next} ssr={size} data-testid="chart" className="updated" />);
    // Even dropping the prop later does not reset the container.
    rerender(<EChart option={next} data-testid="chart" className="updated" />);

    expect(getByTestId("chart").querySelector("canvas")).not.toBeNull();
    expect(init).toHaveBeenCalledTimes(1);
  });

  it("hands React one dangerouslySetInnerHTML object for the component's whole life", () => {
    // React 19.2 writes `innerHTML` again for every new object, even with the
    // same `__html` (19.3 compares the strings), which wipes the live chart.
    // The repo's React can't show that, so check the prop React holds.
    init.mockImplementation((element: HTMLElement) => createMockInstance(element));
    const currentProp = (element: HTMLElement): unknown => {
      const key = Object.keys(element).find((name) => name.startsWith("__reactProps$"))!;
      return (element as unknown as Record<string, { dangerouslySetInnerHTML?: unknown }>)[key]!
        .dangerouslySetInnerHTML;
    };
    const { getByTestId, rerender } = render(
      <EChart option={option} ssr={size} data-testid="chart" />,
    );
    const first = currentProp(getByTestId("chart"));
    expect(first).toEqual({ __html: "" });

    rerender(
      <EChart
        option={{ series: [{ type: "line", data: [4, 5, 6] }] }}
        ssr={{ width: 500, height: 300 }}
        theme="dark"
        className="updated"
        data-testid="chart"
      />,
    );

    expect(currentProp(getByTestId("chart"))).toBe(first);
  });

  it("keeps a caller's suppressHydrationWarning when ssr is off", () => {
    init.mockImplementation((element: HTMLElement) => createMockInstance(element));
    const { getByTestId } = render(
      <EChart option={option} data-testid="chart" suppressHydrationWarning />,
    );
    expect(getByTestId("chart").innerHTML).toBe("");
  });
});
