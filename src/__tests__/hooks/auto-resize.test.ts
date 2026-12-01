/**
 * `autoResize` as an object: a throttle interval and an `onResize` callback,
 * and `zr:`-prefixed events bound on the zrender instance.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vite-plus/test";
import { act, renderHook } from "@testing-library/react";
import * as echarts from "echarts/core";
import { useEcharts } from "../../hooks/use-echarts";
import { clearInstanceCache } from "../../utils/instance-cache";
import { clearGroups } from "../../utils/connect";
import type { AutoResizeOptions, EChartsEvents, UseEchartsOptions } from "../../types";
import { createMockInstance, MockResizeObserver, MockIntersectionObserver } from "../helpers";

vi.mock("echarts/core", async () => (await import("../helpers")).echartsCoreMock());

let observers: MockResizeObserver[] = [];
class TrackingResizeObserver extends MockResizeObserver {
  constructor(callback: ResizeObserverCallback) {
    super(callback);
    observers.push(this);
  }
}
globalThis.ResizeObserver = TrackingResizeObserver as unknown as typeof ResizeObserver;
globalThis.IntersectionObserver =
  MockIntersectionObserver as unknown as typeof IntersectionObserver;

const option: UseEchartsOptions["option"] = { series: [{ type: "line", data: [1, 2, 3] }] };

function mount(initial: Partial<UseEchartsOptions>) {
  const element = document.createElement("div");
  const instance = createMockInstance(element);
  (echarts.init as ReturnType<typeof vi.fn>).mockReturnValue(instance);
  const hook = renderHook((props: Partial<UseEchartsOptions>) => useEcharts({ option, ...props }), {
    initialProps: initial,
  });
  act(() => {
    hook.result.current.ref(element);
  });
  const fire = () => {
    const observer = observers.at(-1)!;
    observer.callback([], observer as unknown as ResizeObserver);
  };
  return { instance, fire, ...hook };
}

describe("autoResize options", () => {
  beforeEach(() => {
    clearInstanceCache();
    clearGroups();
    vi.clearAllMocks();
    observers = [];
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("observes the container for an empty options object", () => {
    mount({ autoResize: {} });
    expect(observers).toHaveLength(1);
  });

  it("calls onResize after each resize it performed", () => {
    const onResize = vi.fn();
    const { instance, fire } = mount({ autoResize: { onResize } });

    fire();
    expect(onResize).not.toHaveBeenCalled();
    vi.advanceTimersToNextFrame();

    expect(instance.resize).toHaveBeenCalledTimes(1);
    expect(onResize).toHaveBeenCalledTimes(1);
    expect(instance.resize.mock.invocationCallOrder[0]).toBeLessThan(
      onResize.mock.invocationCallOrder[0]!,
    );
  });

  it("leaves the chart alone when its size did not change", () => {
    const onResize = vi.fn();
    const { instance, fire } = mount({ autoResize: { onResize } });
    const zr = instance.getZr();
    // The container measures what the chart already has, as it does for the
    // report an observer makes right after observe().
    zr.resize.mockImplementation(() => {});

    fire();
    vi.advanceTimersToNextFrame();

    expect(zr.resize).toHaveBeenCalledTimes(1);
    expect(instance.resize).not.toHaveBeenCalled();
    expect(onResize).not.toHaveBeenCalled();
  });

  it("resizes when only the height changed", () => {
    const onResize = vi.fn();
    const { instance, fire } = mount({ autoResize: { onResize } });
    instance.getZr().resize.mockImplementation(() => {});
    instance.getHeight.mockReturnValueOnce(300).mockReturnValue(320);

    fire();
    vi.advanceTimersToNextFrame();

    expect(instance.resize).toHaveBeenCalledTimes(1);
    expect(onResize).toHaveBeenCalledTimes(1);
  });

  it("does not call onResize when the resize threw", () => {
    const onResize = vi.fn();
    const onError = vi.fn();
    const { instance, fire } = mount({ autoResize: { onResize }, onError });
    instance.resize.mockImplementation(() => {
      throw new Error("resize failed");
    });

    fire();
    vi.advanceTimersToNextFrame();

    expect(onError).toHaveBeenCalledTimes(1);
    expect(onResize).not.toHaveBeenCalled();
  });

  it("routes an onResize that throws through onError", () => {
    const failure = new Error("onResize failed");
    const onError = vi.fn();
    const { fire } = mount({
      autoResize: {
        onResize: () => {
          throw failure;
        },
      },
      onError,
    });

    fire();
    vi.advanceTimersToNextFrame();

    expect(onError).toHaveBeenCalledWith(failure);
  });

  it("uses the latest onResize without recreating the observer", () => {
    const first = vi.fn();
    const second = vi.fn();
    const { fire, rerender } = mount({ autoResize: { onResize: first } });

    rerender({ autoResize: { onResize: second } });
    fire();
    vi.advanceTimersToNextFrame();

    expect(observers).toHaveLength(1);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("throttles to one trailing resize per interval", () => {
    const { instance, fire } = mount({ autoResize: { throttle: 200 } });

    fire();
    vi.advanceTimersByTime(100);
    fire();
    vi.advanceTimersByTime(99);
    expect(instance.resize).not.toHaveBeenCalled();

    // The timer armed by the first change fires; the second rode along.
    vi.advanceTimersByTime(1);
    expect(instance.resize).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(500);
    expect(instance.resize).toHaveBeenCalledTimes(1);

    fire();
    vi.advanceTimersByTime(200);
    expect(instance.resize).toHaveBeenCalledTimes(2);
  });

  it("drops a pending throttled resize on unmount", () => {
    const { instance, fire, unmount } = mount({ autoResize: { throttle: 200 } });

    fire();
    unmount();
    vi.advanceTimersByTime(1000);

    expect(instance.resize).not.toHaveBeenCalled();
  });

  it.each<[string, AutoResizeOptions]>([
    ["0", { throttle: 0 }],
    ["a negative number", { throttle: -5 }],
    ["Infinity", { throttle: Infinity }],
    ["NaN", { throttle: NaN }],
  ])("falls back to one resize per frame for a throttle of %s", (_name, autoResize) => {
    const { instance, fire } = mount({ autoResize });

    fire();
    fire();
    vi.advanceTimersToNextFrame();

    expect(instance.resize).toHaveBeenCalledTimes(1);
  });

  it("skips a resize, and onResize, once the chart is gone", () => {
    const onResize = vi.fn();
    const { instance, fire } = mount({ autoResize: { onResize } });

    fire();
    clearInstanceCache();
    vi.advanceTimersToNextFrame();

    expect(instance.resize).not.toHaveBeenCalled();
    expect(onResize).not.toHaveBeenCalled();
  });

  it("recreates the observer when the interval changes", () => {
    const { rerender } = mount({ autoResize: { throttle: 100 } });
    rerender({ autoResize: { throttle: 100 } });
    expect(observers).toHaveLength(1);

    rerender({ autoResize: { throttle: 300 } });
    expect(observers).toHaveLength(2);
    expect(observers[0]!.disconnect).toHaveBeenCalledTimes(1);
  });
});

describe("zr: events", () => {
  beforeEach(() => {
    clearInstanceCache();
    clearGroups();
    vi.clearAllMocks();
    observers = [];
  });

  it("binds a zr:-prefixed event on the zrender instance, without the prefix", () => {
    const handler = vi.fn();
    const context = { tag: "ctx" };
    const { instance } = mount({ onEvents: { "zr:click": { handler, context } } });
    const zr = instance.getZr();

    expect(instance.on).not.toHaveBeenCalled();
    expect(zr.on).toHaveBeenCalledTimes(1);
    expect(zr.on).toHaveBeenCalledWith("click", expect.any(Function), context);

    const proxy = zr.on.mock.calls[0]![1] as (event: unknown) => void;
    proxy({ offsetX: 10 });
    expect(handler).toHaveBeenCalledWith({ offsetX: 10 });
  });

  it("binds chart events and zrender events side by side", () => {
    const { instance } = mount({ onEvents: { click: () => {}, "zr:mousemove": () => {} } });

    expect(instance.on).toHaveBeenCalledWith("click", expect.any(Function), undefined);
    expect(instance.getZr().on).toHaveBeenCalledWith("mousemove", expect.any(Function), undefined);
  });

  it("calls the latest handler without rebinding", () => {
    const first = vi.fn();
    const second = vi.fn();
    const { instance, rerender } = mount({ onEvents: { "zr:click": first } });
    const zr = instance.getZr();

    rerender({ onEvents: { "zr:click": second } });

    expect(zr.on).toHaveBeenCalledTimes(1);
    expect(zr.off).not.toHaveBeenCalled();
    (zr.on.mock.calls[0]![1] as (event: unknown) => void)("event");
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith("event");
  });

  it("unbinds from the zrender instance when the event is dropped and on unmount", () => {
    const events: EChartsEvents = { "zr:click": () => {}, "zr:dblclick": () => {} };
    const { instance, rerender, unmount } = mount({ onEvents: events });
    const zr = instance.getZr();
    const clickProxy = zr.on.mock.calls.find((call) => call[0] === "click")![1];

    rerender({ onEvents: { "zr:dblclick": () => {} } });
    expect(zr.off).toHaveBeenCalledWith("click", clickProxy);
    expect(instance.off).not.toHaveBeenCalled();

    zr.off.mockClear();
    unmount();
    expect(zr.off).toHaveBeenCalledTimes(1);
    expect(zr.off).toHaveBeenCalledWith("dblclick", expect.any(Function));
  });
});
