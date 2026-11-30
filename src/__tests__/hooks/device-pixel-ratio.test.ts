import { describe, it, expect, vi, beforeEach, afterEach } from "vite-plus/test";
import { act, renderHook } from "@testing-library/react";
import * as echarts from "echarts/core";
import { useEcharts } from "../../hooks/use-echarts";
import { useDevicePixelRatioEpoch } from "../../hooks/internal/use-media";
import { clearInstanceCache } from "../../utils/instance-cache";
import { clearGroups } from "../../utils/connect";
import type { UseEchartsOptions } from "../../types";
import { createMockInstance, MockResizeObserver, MockIntersectionObserver } from "../helpers";

vi.mock("echarts/core", async () => (await import("../helpers")).echartsCoreMock());

globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;
globalThis.IntersectionObserver =
  MockIntersectionObserver as unknown as typeof IntersectionObserver;

const option: UseEchartsOptions["option"] = { series: [{ type: "line", data: [1, 2, 3] }] };

/** `resolution` media queries: each one fires once when the ratio leaves its value. */
function mockResolutionQueries() {
  const queries: Array<{ query: string; listeners: Set<() => void> }> = [];
  const matchMedia = vi.fn((query: string) => {
    const entry = { query, listeners: new Set<() => void>() };
    queries.push(entry);
    return {
      matches: true,
      addEventListener: (_type: string, listener: () => void) => entry.listeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) =>
        entry.listeners.delete(listener),
    };
  });
  vi.stubGlobal("matchMedia", matchMedia);
  return {
    matchMedia,
    queries,
    activeListeners: () => queries.reduce((sum, entry) => sum + entry.listeners.size, 0),
    change(ratio: number) {
      vi.stubGlobal("devicePixelRatio", ratio);
      const current = queries.at(-1)!;
      for (const listener of current.listeners) listener();
    },
  };
}

describe("useDevicePixelRatioEpoch", () => {
  beforeEach(() => {
    vi.stubGlobal("devicePixelRatio", 1);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("is undefined and listens to nothing while disabled", () => {
    const media = mockResolutionQueries();
    const { result } = renderHook(() => useDevicePixelRatioEpoch(false));
    expect(result.current).toBeUndefined();
    expect(media.matchMedia).not.toHaveBeenCalled();
  });

  it("counts changes and re-arms a query for the new ratio", () => {
    const media = mockResolutionQueries();
    const { result, unmount } = renderHook(() => useDevicePixelRatioEpoch(true));
    expect(result.current).toBe(0);
    expect(media.queries.map((entry) => entry.query)).toEqual(["(resolution: 1dppx)"]);

    act(() => media.change(2));
    expect(result.current).toBe(1);
    expect(media.queries.at(-1)!.query).toBe("(resolution: 2dppx)");
    // The query for the old ratio is no longer listened to.
    expect(media.activeListeners()).toBe(1);

    act(() => media.change(1.5));
    expect(result.current).toBe(2);

    unmount();
    expect(media.activeListeners()).toBe(0);
  });

  it("counts a change that happened while it was not listening", () => {
    const media = mockResolutionQueries();
    const { result, rerender } = renderHook(
      ({ enabled }: { enabled: boolean }) => useDevicePixelRatioEpoch(enabled),
      { initialProps: { enabled: true } },
    );
    expect(result.current).toBe(0);

    // The effect is disconnected — as React does for a hidden <Activity>.
    rerender({ enabled: false });
    expect(media.activeListeners()).toBe(0);
    vi.stubGlobal("devicePixelRatio", 2);

    rerender({ enabled: true });
    expect(result.current).toBe(1);
    expect(media.queries.at(-1)!.query).toBe("(resolution: 2dppx)");
    expect(media.activeListeners()).toBe(1);

    // Reconnecting at the same ratio is not a change.
    rerender({ enabled: false });
    rerender({ enabled: true });
    expect(result.current).toBe(1);
  });

  it("stays at 0 where matchMedia is unavailable", () => {
    vi.stubGlobal("matchMedia", undefined);
    const { result } = renderHook(() => useDevicePixelRatioEpoch(true));
    expect(result.current).toBe(0);
  });
});

describe("followDevicePixelRatio", () => {
  beforeEach(() => {
    clearInstanceCache();
    clearGroups();
    vi.clearAllMocks();
    vi.stubGlobal("devicePixelRatio", 1);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function mount(options: Partial<UseEchartsOptions>) {
    const element = document.createElement("div");
    const first = createMockInstance(element);
    const second = createMockInstance(element);
    (echarts.init as ReturnType<typeof vi.fn>)
      .mockReturnValueOnce(first)
      .mockReturnValueOnce(second);
    const hook = renderHook(() => useEcharts({ option, ...options }));
    act(() => {
      hook.result.current.ref(element);
    });
    return { first, second, ...hook };
  }

  it("recreates a canvas chart when the pixel ratio changes", () => {
    const media = mockResolutionQueries();
    const { first, second, result } = mount({ followDevicePixelRatio: true });
    expect(echarts.init).toHaveBeenCalledTimes(1);

    act(() => media.change(2));

    expect(first.dispose).toHaveBeenCalledTimes(1);
    expect(echarts.init).toHaveBeenCalledTimes(2);
    expect(second.setOption).toHaveBeenCalledWith(option, undefined);
    expect(result.current.instance).toBe(second);
  });

  it("tells each new instance the current ratio: zrender only read it at load time", () => {
    const media = mockResolutionQueries();
    mount({ followDevicePixelRatio: true, initOpts: { locale: "ZH" } });
    const lastInitOpts = () => (echarts.init as ReturnType<typeof vi.fn>).mock.calls.at(-1)![2];
    expect(lastInitOpts()).toMatchObject({ devicePixelRatio: 1, locale: "ZH" });

    act(() => media.change(2));

    expect(echarts.init).toHaveBeenCalledTimes(2);
    expect(lastInitOpts()).toMatchObject({ devicePixelRatio: 2, locale: "ZH" });
  });

  it.each([0.5, 0, undefined])("never goes below 1, like zrender (ratio %s)", (ratio) => {
    mockResolutionQueries();
    vi.stubGlobal("devicePixelRatio", ratio);
    mount({ followDevicePixelRatio: true });
    expect((echarts.init as ReturnType<typeof vi.fn>).mock.calls.at(-1)![2]).toMatchObject({
      devicePixelRatio: 1,
    });
  });

  it.each([undefined, null])(
    "follows, and passes the current ratio, when initOpts.devicePixelRatio is %s",
    (devicePixelRatio) => {
      const media = mockResolutionQueries();
      mount({
        followDevicePixelRatio: true,
        initOpts: { devicePixelRatio } as UseEchartsOptions["initOpts"],
      });
      const lastInitOpts = () => (echarts.init as ReturnType<typeof vi.fn>).mock.calls.at(-1)![2];
      expect(lastInitOpts()).toMatchObject({ devicePixelRatio: 1 });

      act(() => media.change(2));

      expect(echarts.init).toHaveBeenCalledTimes(2);
      expect(lastInitOpts()).toMatchObject({ devicePixelRatio: 2 });
    },
  );

  it("leaves the ratio to ECharts when the chart does not follow it", () => {
    mount({});
    expect((echarts.init as ReturnType<typeof vi.fn>).mock.calls[0]![2]).not.toHaveProperty(
      "devicePixelRatio",
    );
  });

  it("is off by default", () => {
    const media = mockResolutionQueries();
    mount({});
    expect(media.matchMedia).not.toHaveBeenCalled();
  });

  it.each<[string, Partial<UseEchartsOptions>]>([
    ["the SVG renderer", { renderer: "svg" }],
    ["an explicit initOpts.devicePixelRatio", { initOpts: { devicePixelRatio: 2 } }],
  ])("does nothing for %s", (_name, options) => {
    const media = mockResolutionQueries();
    mount({ followDevicePixelRatio: true, ...options });
    expect(media.matchMedia).not.toHaveBeenCalled();
  });
});
