/**
 * <EChartsProvider> defaults, their precedence against a chart's own options,
 * and the "auto" theme that follows the system color scheme.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vite-plus/test";
import { act, render } from "@testing-library/react";
import { memo, use, type ReactNode } from "react";
import * as echarts from "echarts/core";
import { EChart } from "../../components/EChart";
import { EChartsProvider } from "../../components/EChartsProvider";
import { EChartsContext } from "../../context";
import { clearInstanceCache } from "../../utils/instance-cache";
import { clearGroups } from "../../utils/connect";
import { __resetThemeStateForTesting__ } from "../../themes";
import type { EChartProps, EChartsDefaults } from "../../types";
import { createMockInstance, MockResizeObserver, MockIntersectionObserver } from "../helpers";

vi.mock("echarts/core", async () => (await import("../helpers")).echartsCoreMock());

const option: EChartProps["option"] = { series: [{ type: "line", data: [1, 2, 3] }] };

let resizeObservers: MockResizeObserver[] = [];
class TrackingResizeObserver extends MockResizeObserver {
  constructor(callback: ResizeObserverCallback) {
    super(callback);
    resizeObservers.push(this);
  }
}
class NeverIntersecting {
  observe = vi.fn();
  disconnect = vi.fn();
}

/** A controllable `prefers-color-scheme` media query. */
function mockColorScheme(initiallyDark: boolean) {
  let dark = initiallyDark;
  const listeners = new Set<() => void>();
  const matchMedia = vi.fn(() => ({
    get matches() {
      return dark;
    },
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
  }));
  vi.stubGlobal("matchMedia", matchMedia);
  return {
    matchMedia,
    listenerCount: () => listeners.size,
    set(next: boolean) {
      dark = next;
      for (const listener of listeners) listener();
    },
  };
}

function mount(ui: ReactNode) {
  const instance = createMockInstance();
  (echarts.init as ReturnType<typeof vi.fn>).mockReturnValue(instance);
  const view = render(ui);
  const init = echarts.init as ReturnType<typeof vi.fn>;
  return { instance, init, ...view };
}

describe("EChartsProvider", () => {
  beforeEach(() => {
    clearInstanceCache();
    clearGroups();
    __resetThemeStateForTesting__();
    vi.clearAllMocks();
    resizeObservers = [];
    globalThis.ResizeObserver = TrackingResizeObserver as unknown as typeof ResizeObserver;
    globalThis.IntersectionObserver =
      MockIntersectionObserver as unknown as typeof IntersectionObserver;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("leaves charts untouched when it sets nothing", () => {
    const { init, instance } = mount(
      <EChartsProvider>
        <EChart option={option} />
      </EChartsProvider>,
    );
    expect(init).toHaveBeenCalledWith(expect.any(HTMLElement), null, { renderer: "canvas" });
    expect(instance.setOption).toHaveBeenCalledWith(option, undefined);
    expect(resizeObservers).toHaveLength(1);
  });

  it("supplies theme, renderer, initOpts and setOptionOpts", () => {
    const { init, instance } = mount(
      <EChartsProvider
        theme="dark"
        renderer="svg"
        initOpts={{ locale: "ZH" }}
        setOptionOpts={{ silent: true }}
      >
        <EChart option={option} />
      </EChartsProvider>,
    );
    expect(init).toHaveBeenCalledWith(expect.any(HTMLElement), "dark", {
      renderer: "svg",
      locale: "ZH",
    });
    expect(instance.setOption).toHaveBeenCalledWith(option, { silent: true });
  });

  it("lets a chart's own option win over the default", () => {
    const { init, instance } = mount(
      <EChartsProvider
        theme="dark"
        renderer="svg"
        initOpts={{ locale: "ZH" }}
        setOptionOpts={{ silent: true }}
      >
        <EChart
          option={option}
          theme="light"
          renderer="canvas"
          initOpts={{ locale: "EN" }}
          setOptionOpts={{ lazyUpdate: true }}
        />
      </EChartsProvider>,
    );
    // Whole values, not merged: the chart's initOpts replaces the default one.
    expect(init).toHaveBeenCalledWith(expect.any(HTMLElement), null, {
      renderer: "canvas",
      locale: "EN",
    });
    expect(instance.setOption).toHaveBeenCalledWith(option, { lazyUpdate: true });
  });

  it("merges loadingOption key by key, chart on top", () => {
    const { instance } = mount(
      <EChartsProvider loadingOption={{ text: "Loading", color: "#111" }}>
        <EChart option={option} showLoading loadingOption={{ text: "Fetching" }} />
      </EChartsProvider>,
    );
    expect(instance.showLoading).toHaveBeenCalledWith({ text: "Fetching", color: "#111" });
  });

  it("uses the default loadingOption alone when the chart has none", () => {
    const loadingOption = { text: "Loading" };
    const { instance } = mount(
      <EChartsProvider loadingOption={loadingOption}>
        <EChart option={option} showLoading />
      </EChartsProvider>,
    );
    expect(instance.showLoading).toHaveBeenCalledWith(loadingOption);
  });

  it("routes errors to the default onError unless the chart has its own", () => {
    const defaultOnError = vi.fn();
    const ownOnError = vi.fn();
    const failure = new Error("init failed");
    (echarts.init as ReturnType<typeof vi.fn>).mockImplementation(() => {
      throw failure;
    });

    render(
      <EChartsProvider onError={defaultOnError}>
        <EChart option={option} />
        <EChart option={option} onError={ownOnError} />
      </EChartsProvider>,
    );

    expect(defaultOnError).toHaveBeenCalledTimes(1);
    expect(defaultOnError).toHaveBeenCalledWith(failure);
    expect(ownOnError).toHaveBeenCalledTimes(1);
  });

  it("supplies lazyInit and autoResize, both overridable per chart", () => {
    globalThis.IntersectionObserver = NeverIntersecting as unknown as typeof IntersectionObserver;
    const { init } = mount(
      <EChartsProvider lazyInit autoResize={false}>
        <EChart option={option} />
      </EChartsProvider>,
    );
    // Deferred by the default lazyInit, and not observed for resizes.
    expect(init).not.toHaveBeenCalled();
    expect(resizeObservers).toHaveLength(0);

    mount(
      <EChartsProvider lazyInit autoResize={false}>
        <EChart option={option} lazyInit={false} autoResize />
      </EChartsProvider>,
    );
    expect(init).toHaveBeenCalledTimes(1);
    expect(resizeObservers).toHaveLength(1);
  });

  it("nests: an inner provider overrides only what it sets", () => {
    const outerOnError = vi.fn();
    const { init, instance } = mount(
      <EChartsProvider
        theme="dark"
        renderer="svg"
        lazyInit={false}
        autoResize
        followDevicePixelRatio={false}
        loadingOption={{ text: "Loading", color: "#111" }}
        onError={outerOnError}
      >
        <EChartsProvider renderer="canvas" loadingOption={{ color: "#222" }}>
          <EChart option={option} showLoading />
        </EChartsProvider>
      </EChartsProvider>,
    );
    expect(init).toHaveBeenCalledWith(expect.any(HTMLElement), "dark", { renderer: "canvas" });
    expect(instance.showLoading).toHaveBeenCalledWith({ text: "Loading", color: "#222" });
  });

  it("nests: an inner provider inherits or overrides every remaining default", () => {
    const seen: Array<EChartsDefaults | null> = [];
    function Probe() {
      seen.push(use(EChartsContext));
      return null;
    }
    const outerOnError = vi.fn();
    const innerOnError = vi.fn();
    const outer = {
      setOptionOpts: { lazyUpdate: true },
      initOpts: { width: 300 },
      followDevicePixelRatio: true,
      onError: outerOnError,
    };

    render(
      <EChartsProvider {...outer}>
        <EChartsProvider>
          <Probe />
        </EChartsProvider>
        <EChartsProvider
          setOptionOpts={{ silent: true }}
          initOpts={{ width: 500 }}
          followDevicePixelRatio={false}
          onError={innerOnError}
        >
          <Probe />
        </EChartsProvider>
      </EChartsProvider>,
    );

    expect(seen[0]).toMatchObject(outer);
    expect(seen[1]).toMatchObject({
      setOptionOpts: { silent: true },
      initOpts: { width: 500 },
      followDevicePixelRatio: false,
      onError: innerOnError,
    });
  });

  it("keeps one context value while its props are unchanged, so consumers do not re-render", () => {
    let renders = 0;
    const Probe = memo(function Probe() {
      use(EChartsContext);
      renders += 1;
      return null;
    });
    const probe = <Probe />;
    const loadingOption = { text: "Loading" };
    const onError = vi.fn();
    const tree = (theme: string) => (
      <EChartsProvider theme={theme} loadingOption={loadingOption} onError={onError}>
        <EChartsProvider renderer="svg">{probe}</EChartsProvider>
      </EChartsProvider>
    );
    const { rerender } = render(tree("dark"));
    expect(renders).toBe(1);

    rerender(tree("dark"));
    expect(renders).toBe(1);

    rerender(tree("vintage"));
    expect(renders).toBe(2);
  });

  it("applies a default that changes later to the live chart", () => {
    const tree = (theme: string | undefined, text: string) => (
      <EChartsProvider theme={theme} loadingOption={{ text }}>
        <EChartsProvider renderer="canvas">
          <EChart option={option} showLoading />
        </EChartsProvider>
      </EChartsProvider>
    );
    const { init, instance, rerender } = mount(tree("dark", "Loading"));

    // Same defaults: nothing is re-applied.
    rerender(tree("dark", "Loading"));
    expect(instance.setTheme).not.toHaveBeenCalled();
    expect(instance.showLoading).toHaveBeenCalledTimes(1);

    rerender(tree(undefined, "Still loading"));
    expect(instance.setTheme).toHaveBeenCalledWith({});
    expect(instance.showLoading).toHaveBeenLastCalledWith({ text: "Still loading" });
    expect(init).toHaveBeenCalledTimes(1);
  });

  it("nests: an inner loadingOption stands alone when the outer has none", () => {
    const { instance } = mount(
      <EChartsProvider theme="dark">
        <EChartsProvider loadingOption={{ color: "#222" }}>
          <EChart option={option} showLoading />
        </EChartsProvider>
      </EChartsProvider>,
    );
    expect(instance.showLoading).toHaveBeenCalledWith({ color: "#222" });
  });
});

describe('theme="auto"', () => {
  beforeEach(() => {
    clearInstanceCache();
    clearGroups();
    __resetThemeStateForTesting__();
    vi.clearAllMocks();
    globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;
    globalThis.IntersectionObserver =
      MockIntersectionObserver as unknown as typeof IntersectionObserver;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("initializes with ECharts' dark theme when the system prefers dark", () => {
    mockColorScheme(true);
    const { init } = mount(<EChart option={option} theme="auto" />);
    expect(init).toHaveBeenCalledWith(expect.any(HTMLElement), "dark", expect.any(Object));
  });

  it("initializes with the default theme otherwise", () => {
    mockColorScheme(false);
    const { init } = mount(<EChart option={option} theme="auto" />);
    expect(init).toHaveBeenCalledWith(expect.any(HTMLElement), null, expect.any(Object));
  });

  it("follows the system color scheme live, without recreating the chart", () => {
    const scheme = mockColorScheme(false);
    const { init, instance, unmount } = mount(
      <EChartsProvider theme="auto">
        <EChart option={option} />
      </EChartsProvider>,
    );

    act(() => scheme.set(true));
    expect(instance.setTheme).toHaveBeenLastCalledWith("dark");

    act(() => scheme.set(false));
    expect(instance.setTheme).toHaveBeenLastCalledWith({});
    expect(init).toHaveBeenCalledTimes(1);

    unmount();
    expect(scheme.listenerCount()).toBe(0);
  });

  it("does not query the color scheme for any other theme", () => {
    const scheme = mockColorScheme(true);
    const { init } = mount(<EChart option={option} theme="light" />);
    expect(scheme.matchMedia).not.toHaveBeenCalled();
    expect(init).toHaveBeenCalledWith(expect.any(HTMLElement), null, expect.any(Object));
  });

  it("falls back to the default theme where matchMedia is unavailable", () => {
    vi.stubGlobal("matchMedia", undefined);
    const { init } = mount(<EChart option={option} theme="auto" />);
    expect(init).toHaveBeenCalledWith(expect.any(HTMLElement), null, expect.any(Object));
  });
});
