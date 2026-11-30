/**
 * `<Activity>` keep-alive: a chart whose subtree React hides keeps its
 * instance, a chart that really unmounts is disposed.
 */
import { describe, it, expect, vi, beforeEach } from "vite-plus/test";
import { act, render } from "@testing-library/react";
import { Activity, StrictMode, Suspense, use, useEffect, type ReactNode } from "react";
import * as echarts from "echarts/core";
import { EChart } from "../../components/EChart";
import { useEcharts } from "../../hooks/use-echarts";
import { clearInstanceCache, getCachedInstance } from "../../utils/instance-cache";
import { clearGroups, getGroupInstances } from "../../utils/connect";
import type { EChartProps } from "../../types";
import {
  createMockInstance,
  MockResizeObserver,
  MockIntersectionObserver,
  withNodeEnv,
} from "../helpers";

vi.mock("echarts/core", async () => (await import("../helpers")).echartsCoreMock());

globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;
globalThis.IntersectionObserver =
  MockIntersectionObserver as unknown as typeof IntersectionObserver;

type Option = EChartProps["option"];
const option: Option = { series: [{ type: "line", data: [1, 2, 3] }] };
const init = echarts.init as ReturnType<typeof vi.fn>;

// MutationObserver callbacks are delivered asynchronously.
function flushMutations() {
  return act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
}

function Tab({ visible, children }: { visible: boolean; children: ReactNode }) {
  return <Activity mode={visible ? "visible" : "hidden"}>{children}</Activity>;
}

describe("Activity keep-alive", () => {
  beforeEach(() => {
    clearInstanceCache();
    clearGroups();
    vi.clearAllMocks();
    document.body.replaceChildren();
  });

  function setup(props: Partial<EChartProps> = {}) {
    const instance = createMockInstance();
    init.mockReturnValue(instance);
    const ui = (visible: boolean, extra: Partial<EChartProps> = {}) => (
      <Tab visible={visible}>
        <EChart option={option} data-testid="chart" {...props} {...extra} />
      </Tab>
    );
    const view = render(ui(true));
    const element = view.getByTestId("chart");
    return { instance, element, ui, ...view };
  }

  it("keeps the instance while the subtree is hidden and takes it back on show", () => {
    const { instance, element, ui, rerender } = setup();
    expect(init).toHaveBeenCalledTimes(1);

    rerender(ui(false));
    expect(instance.dispose).not.toHaveBeenCalled();
    expect(getCachedInstance(element)).toBe(instance);

    rerender(ui(true));
    expect(init).toHaveBeenCalledTimes(1);
    expect(instance.dispose).not.toHaveBeenCalled();
    // Nothing changed while hidden, so nothing is applied again.
    expect(instance.setOption).toHaveBeenCalledTimes(1);
  });

  it("releases listeners while hidden and binds them again on show", () => {
    const { instance, ui, rerender } = setup({ onEvents: { click: () => {} } });
    expect(instance.on).toHaveBeenCalledTimes(1);

    rerender(ui(false));
    expect(instance.off).toHaveBeenCalledTimes(1);

    rerender(ui(true));
    expect(instance.on).toHaveBeenCalledTimes(2);
  });

  it("keeps loading state and group membership across hide and show", () => {
    const { instance, ui, rerender } = setup({ showLoading: true, group: "tabs" });
    expect(instance.showLoading).toHaveBeenCalledTimes(1);

    rerender(ui(false));
    expect(getGroupInstances("tabs")).toContain(instance);

    rerender(ui(true));
    expect(instance.showLoading).toHaveBeenCalledTimes(1);
    expect(instance.hideLoading).not.toHaveBeenCalled();
    expect(echarts.connect).toHaveBeenCalledTimes(1);
  });

  it("applies what changed while hidden when the chart is shown again", () => {
    const { instance, ui, rerender } = setup();
    const next: Option = { series: [{ type: "line", data: [4, 5, 6] }] };

    // React still renders hidden subtrees, but runs no effects in them.
    rerender(ui(false, { option: next, theme: "dark", showLoading: true }));
    expect(instance.setOption).toHaveBeenCalledTimes(1);
    expect(instance.setTheme).not.toHaveBeenCalled();

    rerender(ui(true, { option: next, theme: "dark", showLoading: true }));

    // The theme switch carries the new option; it is not applied a second time.
    expect(instance.setTheme).toHaveBeenCalledWith("dark");
    expect(instance.setOption).toHaveBeenCalledTimes(2);
    expect(instance.setOption).toHaveBeenLastCalledWith(next, { notMerge: true, lazyUpdate: true });
    expect(instance.showLoading).toHaveBeenCalledTimes(1);
    expect(init).toHaveBeenCalledTimes(1);
  });

  it("merges an option that changed while hidden", () => {
    const { instance, ui, rerender } = setup();
    const next: Option = { series: [{ type: "line", data: [4, 5, 6] }] };

    rerender(ui(false, { option: next }));
    rerender(ui(true, { option: next }));

    expect(instance.setOption).toHaveBeenCalledTimes(2);
    expect(instance.setOption).toHaveBeenLastCalledWith(next, undefined);
  });

  it("recreates the instance when a structural option changed while hidden", () => {
    const { instance, element, ui, rerender } = setup();
    const svgInstance = createMockInstance();

    rerender(ui(false, { renderer: "svg" }));
    expect(instance.dispose).not.toHaveBeenCalled();

    init.mockReturnValue(svgInstance);
    rerender(ui(true, { renderer: "svg" }));

    expect(instance.dispose).toHaveBeenCalledTimes(1);
    expect(init).toHaveBeenCalledTimes(2);
    expect(svgInstance.setOption).toHaveBeenCalledWith(option, undefined);
    expect(getCachedInstance(element)).toBe(svgInstance);
  });

  it("exposes no instance while hidden and the same one after", () => {
    const seen: unknown[] = [];
    function Chart() {
      const { ref, instance } = useEcharts({ option });
      useEffect(() => {
        seen.push(instance);
      }, [instance]);
      return <div ref={ref} />;
    }
    const instance = createMockInstance();
    init.mockReturnValue(instance);
    const ui = (visible: boolean) => (
      <Tab visible={visible}>
        <Chart />
      </Tab>
    );
    const { rerender } = render(ui(true));
    rerender(ui(false));
    rerender(ui(true));

    expect(seen.at(-1)).toBe(instance);
    expect(seen.filter((value) => value === instance)).toHaveLength(2);
  });

  it("disposes on a real unmount", () => {
    const { instance, element, unmount } = setup();

    unmount();

    expect(instance.dispose).toHaveBeenCalledTimes(1);
    expect(getCachedInstance(element)).toBeUndefined();
  });

  it("disposes a hidden chart once its boundary is removed", async () => {
    const { instance, element, ui, rerender, unmount } = setup({ group: "tabs" });
    rerender(ui(false));

    // React runs no cleanup for effects that are already disconnected.
    unmount();
    expect(instance.dispose).not.toHaveBeenCalled();

    await flushMutations();
    expect(instance.dispose).toHaveBeenCalledTimes(1);
    expect(getCachedInstance(element)).toBeUndefined();
    expect(getGroupInstances("tabs")).not.toContain(instance);
  });

  it("does not mistake taking its own instance back for a shared container", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const instance = createMockInstance();
    init.mockReturnValue(instance);
    const ui = (visible: boolean) => (
      <Tab visible={visible}>
        <div style={{ width: 100, height: 100 }}>
          <EChart option={option} />
        </div>
      </Tab>
    );
    let view!: ReturnType<typeof render>;
    withNodeEnv("development", () => {
      view = render(ui(true));
      view.rerender(ui(false));
      view.rerender(ui(true));
    });

    expect(warnSpy).not.toHaveBeenCalledWith(expect.stringContaining("multiple hooks share"));
    warnSpy.mockRestore();
  });

  it("creates one instance and keeps it under StrictMode", () => {
    const instance = createMockInstance();
    init.mockReturnValue(instance);
    const ui = (visible: boolean) => (
      <StrictMode>
        <Tab visible={visible}>
          <EChart option={option} />
        </Tab>
      </StrictMode>
    );

    const { rerender, unmount } = render(ui(true));
    expect(init).toHaveBeenCalledTimes(1);
    expect(instance.dispose).not.toHaveBeenCalled();

    rerender(ui(false));
    rerender(ui(true));
    expect(init).toHaveBeenCalledTimes(1);
    expect(instance.dispose).not.toHaveBeenCalled();

    unmount();
    expect(instance.dispose).toHaveBeenCalledTimes(1);
  });

  it("starts hidden without creating a chart, then creates it on first show", () => {
    const instance = createMockInstance();
    init.mockReturnValue(instance);
    const ui = (visible: boolean) => (
      <Tab visible={visible}>
        <EChart option={option} />
      </Tab>
    );

    const { rerender } = render(ui(false));
    expect(init).not.toHaveBeenCalled();

    rerender(ui(true));
    expect(init).toHaveBeenCalledTimes(1);
  });

  it("routes a failing dispose on unmount through onError", () => {
    const onError = vi.fn();
    const failure = new Error("dispose failed");
    const { instance, unmount } = setup({ onError });
    instance.dispose.mockImplementation(() => {
      throw failure;
    });

    unmount();

    expect(onError).toHaveBeenCalledWith(failure);
  });
});

// A Suspense boundary that suspends again hides its content the same way, but
// only disconnects layout effects: the instance is released, not settled.
describe("re-suspending Suspense boundary", () => {
  beforeEach(() => {
    clearInstanceCache();
    clearGroups();
    vi.clearAllMocks();
    document.body.replaceChildren();
  });

  const pending = () => new Promise<string>(() => {});
  const settled = (value: string) => Promise.resolve(value);

  function Data({ resource }: { resource: Promise<string> }) {
    return <span data-testid="data">{use(resource)}</span>;
  }
  const page = (resource: Promise<string>) => (
    <Suspense fallback={<p data-testid="fallback">loading</p>}>
      <EChart option={option} data-testid="chart" onEvents={{ click: () => {} }} />
      <Data resource={resource} />
    </Suspense>
  );

  async function setup() {
    const instance = createMockInstance();
    init.mockReturnValue(instance);
    const view = render(page(pending()));
    const show = (resource: Promise<string>) => act(async () => view.rerender(page(resource)));
    await show(settled("one"));
    expect(view.getByTestId("data").textContent).toBe("one");
    return { instance, show, ...view };
  }

  it("keeps the instance across suspend and reveal", async () => {
    const { instance, show, getByTestId, queryByTestId } = await setup();
    expect(init).toHaveBeenCalledTimes(1);

    await show(pending());
    expect(queryByTestId("fallback")).not.toBeNull();
    expect(instance.dispose).not.toHaveBeenCalled();
    expect(instance.off).toHaveBeenCalledTimes(1);

    await show(settled("two"));
    expect(getByTestId("data").textContent).toBe("two");

    expect(init).toHaveBeenCalledTimes(1);
    expect(instance.dispose).not.toHaveBeenCalled();
    // Taken back as it was: nothing re-applied, listeners bound again.
    expect(instance.setOption).toHaveBeenCalledTimes(1);
    expect(instance.on).toHaveBeenCalledTimes(2);
    expect(getCachedInstance(getByTestId("chart"))).toBe(instance);
  });

  it("does not resize the chart while it is hidden", async () => {
    const onResize = vi.fn();
    const instance = createMockInstance();
    init.mockReturnValue(instance);
    const tree = (resource: Promise<string>) => (
      <Suspense fallback={<p>loading</p>}>
        <EChart option={option} autoResize={{ onResize }} />
        <Data resource={resource} />
      </Suspense>
    );
    const view = render(tree(pending()));
    const show = (resource: Promise<string>) => act(async () => view.rerender(tree(resource)));
    // The tab coming back to the foreground resyncs every chart at once.
    const resync = () =>
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
    await show(settled("one"));
    resync();
    expect(instance.resize).toHaveBeenCalledTimes(1);

    // The resize effect stays connected under a suspended boundary.
    await show(pending());
    resync();
    expect(instance.resize).toHaveBeenCalledTimes(1);
    expect(onResize).toHaveBeenCalledTimes(1);

    await show(settled("two"));
    resync();
    expect(instance.resize).toHaveBeenCalledTimes(2);
    expect(onResize).toHaveBeenCalledTimes(2);
  });

  it("disposes when the boundary is removed while suspended", async () => {
    const { instance, show, unmount } = await setup();

    await show(pending());
    unmount();
    await flushMutations();

    expect(instance.dispose).toHaveBeenCalledTimes(1);
  });

  it("disposes on unmount after a reveal", async () => {
    const { instance, show, unmount } = await setup();
    await show(pending());
    await show(settled("two"));

    unmount();

    expect(instance.dispose).toHaveBeenCalledTimes(1);
  });
});
