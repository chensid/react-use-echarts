import { describe, it, expect, vi, beforeEach } from "vite-plus/test";
import { act, renderHook } from "@testing-library/react";
import * as echarts from "echarts/core";
import { useEcharts } from "../../hooks/use-echarts";
import { getCachedInstance, clearInstanceCache } from "../../utils/instance-cache";
import { clearGroups } from "../../utils/connect";
import type { UseEchartsOptions, UseEchartsReturn } from "../../types";
import { __resetThemeStateForTesting__, registerCustomTheme } from "../../themes";
import { createMockInstance, MockResizeObserver, MockIntersectionObserver } from "../helpers";

vi.mock("echarts/core", async () => (await import("../helpers")).echartsCoreMock());

globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;
globalThis.IntersectionObserver =
  MockIntersectionObserver as unknown as typeof IntersectionObserver;

describe("Theme change behavior", () => {
  beforeEach(() => {
    clearInstanceCache();
    clearGroups();
    __resetThemeStateForTesting__();
    vi.clearAllMocks();
  });

  const baseOption = { series: [{ type: "line" as const, data: [1, 2, 3] }] };

  function mount(theme: UseEchartsOptions["theme"], extra?: Partial<UseEchartsOptions>) {
    const element = document.createElement("div");
    const instance = createMockInstance(element);
    (echarts.init as ReturnType<typeof vi.fn>).mockReturnValue(instance);
    const hook = renderHook<UseEchartsReturn, { theme: UseEchartsOptions["theme"] }>(
      ({ theme }) => useEcharts({ option: baseOption, ...extra, theme }),
      { initialProps: { theme } },
    );
    // Attach the element to the hook's callback ref; the queued setState
    // schedules a re-render that triggers the lifecycle effect.
    act(() => {
      hook.result.current.ref(element);
    });
    return { element, instance, ...hook };
  }

  it("switches the theme on the live instance instead of recreating it", () => {
    const { element, instance, result, rerender } = mount("light");
    const before = result.current.instance;
    expect(echarts.init).toHaveBeenCalledTimes(1);
    expect(instance.setOption).toHaveBeenCalledTimes(1);

    rerender({ theme: "dark" });

    expect(echarts.init).toHaveBeenCalledTimes(1);
    expect(instance.dispose).not.toHaveBeenCalled();
    expect(instance.setTheme).toHaveBeenCalledTimes(1);
    expect(instance.setTheme).toHaveBeenCalledWith("dark");
    expect(getCachedInstance(element)).toBe(instance);
    // Same object: consumers' `useEffect([instance])` does not re-run.
    expect(result.current.instance).toBe(before);
  });

  it("resets ECharts' option backup to the current option before switching", () => {
    const { instance, rerender } = mount("light", { setOptionOpts: { silent: true } });
    instance.setOption.mockClear();

    rerender({ theme: "dark" });

    // setTheme() rebuilds from the backup, so the declared option goes in first
    // as a lazy notMerge call; setTheme then renders it once.
    expect(instance.setOption).toHaveBeenCalledTimes(1);
    expect(instance.setOption).toHaveBeenCalledWith(baseOption, {
      silent: true,
      notMerge: true,
      lazyUpdate: true,
    });
    expect(instance.setOption.mock.invocationCallOrder[0]).toBeLessThan(
      instance.setTheme.mock.invocationCallOrder[0]!,
    );
  });

  it("drops a declared replaceMerge from the reset call", () => {
    const { instance, rerender } = mount("light", {
      setOptionOpts: { replaceMerge: ["series"] },
    });
    instance.setOption.mockClear();

    rerender({ theme: "dark" });

    expect(instance.setOption).toHaveBeenCalledWith(baseOption, {
      notMerge: true,
      lazyUpdate: true,
    });
  });

  it("goes back to the default theme with an empty theme object", () => {
    const { instance, rerender } = mount("dark");

    rerender({ theme: undefined });
    expect(instance.setTheme).toHaveBeenLastCalledWith({});

    rerender({ theme: "dark" });
    rerender({ theme: "light" });
    expect(instance.setTheme).toHaveBeenLastCalledWith({});
    expect(instance.setTheme).toHaveBeenCalledTimes(3);
  });

  it("resets first for a name the library cannot vouch for, as init would fall back", () => {
    const { instance, rerender } = mount("dark");

    // ECharts ignores an unregistered name and would keep the dark theme.
    rerender({ theme: "registered-elsewhere" });

    expect(instance.setTheme.mock.calls).toEqual([[{}], ["registered-elsewhere"]]);
  });

  it("switches in one call to a theme registered through the library", () => {
    registerCustomTheme("brand", { color: ["#123456"] });
    const { instance, rerender } = mount("dark");

    rerender({ theme: "brand" });

    expect(instance.setTheme.mock.calls).toEqual([["brand"]]);
  });

  it("does not re-apply the option on a later unrelated render", () => {
    const { instance, rerender } = mount("light");
    rerender({ theme: "dark" });
    instance.setOption.mockClear();

    // Unrelated re-render: the option the switch applied is still current.
    rerender({ theme: "dark" });
    expect(instance.setOption).not.toHaveBeenCalled();
  });

  it("keeps events, loading and group as they are", () => {
    const { instance, rerender } = mount("light", {
      onEvents: { click: () => {} },
      showLoading: true,
      group: "g",
    });
    expect(instance.on).toHaveBeenCalledTimes(1);
    expect(instance.showLoading).toHaveBeenCalledTimes(1);

    rerender({ theme: "dark" });

    expect(instance.on).toHaveBeenCalledTimes(1);
    expect(instance.off).not.toHaveBeenCalled();
    expect(instance.showLoading).toHaveBeenCalledTimes(1);
    expect(instance.hideLoading).not.toHaveBeenCalled();
  });

  it("routes a failing switch through onError and does not retry it", () => {
    const onError = vi.fn();
    const failure = new Error("setTheme failed");
    const { instance, rerender } = mount("light", { onError });
    instance.setTheme.mockImplementation(() => {
      throw failure;
    });

    rerender({ theme: "dark" });
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(failure);

    // Same theme again: the attempt is on record, so nothing is replayed.
    rerender({ theme: "dark" });
    expect(onError).toHaveBeenCalledTimes(1);
    expect(instance.setTheme).toHaveBeenCalledTimes(1);
  });

  it("logs a failing switch when there is no onError", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const failure = new Error("setTheme failed");
    const { instance, rerender } = mount("light");
    instance.setTheme.mockImplementation(() => {
      throw failure;
    });

    rerender({ theme: "dark" });

    expect(errorSpy).toHaveBeenCalledWith("ECharts theme switch failed:", failure);
  });

  it("rebuilds from the next option after a failed switch", () => {
    const element = document.createElement("div");
    const instance = createMockInstance(element);
    (echarts.init as ReturnType<typeof vi.fn>).mockReturnValue(instance);
    instance.setTheme.mockImplementationOnce(() => {
      throw new Error("setTheme failed");
    });
    const next = { series: [{ type: "line" as const, data: [4, 5, 6] }] };

    const { result, rerender } = renderHook(
      ({ theme, option }: { theme?: string; option: typeof baseOption }) =>
        useEcharts({ option, theme, onError: () => {} }),
      { initialProps: { theme: "light", option: baseOption } },
    );
    act(() => {
      result.current.ref(element);
    });
    rerender({ theme: "dark", option: baseOption });

    // The chart may be half-switched, so the hook no longer vouches for what
    // it shows: the next option replaces it instead of merging into it.
    rerender({ theme: "dark", option: next });
    expect(instance.setOption).toHaveBeenLastCalledWith(next, { notMerge: true });
  });

  it("merges the next option after a successful switch", () => {
    const element = document.createElement("div");
    const instance = createMockInstance(element);
    (echarts.init as ReturnType<typeof vi.fn>).mockReturnValue(instance);
    const next = { series: [{ type: "line" as const, data: [4, 5, 6] }] };

    const { result, rerender } = renderHook(
      ({ theme, option }: { theme?: string; option: typeof baseOption }) =>
        useEcharts({ option, theme }),
      { initialProps: { theme: "light", option: baseOption } },
    );
    act(() => {
      result.current.ref(element);
    });
    rerender({ theme: "dark", option: baseOption });

    rerender({ theme: "dark", option: next });
    expect(instance.setOption).toHaveBeenLastCalledWith(next, undefined);
  });

  it("switches with a non-object option and replaces the next real one", () => {
    const element = document.createElement("div");
    const instance = createMockInstance(element);
    (echarts.init as ReturnType<typeof vi.fn>).mockReturnValue(instance);
    type Option = typeof baseOption;
    const { result, rerender } = renderHook(
      ({ theme, option }: { theme?: string; option: Option }) => useEcharts({ option, theme }),
      { initialProps: { theme: "light", option: null as unknown as Option } },
    );
    act(() => {
      result.current.ref(element);
    });

    rerender({ theme: "dark", option: null as unknown as Option });
    expect(instance.setTheme).toHaveBeenCalledWith("dark");

    // Nothing is known about what the chart holds, so the option replaces it.
    rerender({ theme: "dark", option: baseOption });
    expect(instance.setOption).toHaveBeenLastCalledWith(baseOption, { notMerge: true });
  });

  it("applies a theme and an option that change together in one switch", () => {
    const element = document.createElement("div");
    const instance = createMockInstance(element);
    (echarts.init as ReturnType<typeof vi.fn>).mockReturnValue(instance);
    const next = { series: [{ type: "line" as const, data: [4, 5, 6] }] };

    const { result, rerender } = renderHook(
      ({ theme, option }: { theme?: string; option: typeof baseOption }) =>
        useEcharts({ option, theme }),
      { initialProps: { theme: "light", option: baseOption } },
    );
    act(() => {
      result.current.ref(element);
    });
    instance.setOption.mockClear();

    rerender({ theme: "dark", option: next });

    expect(instance.setOption).toHaveBeenCalledTimes(1);
    expect(instance.setOption).toHaveBeenCalledWith(next, { notMerge: true, lazyUpdate: true });
  });
});
