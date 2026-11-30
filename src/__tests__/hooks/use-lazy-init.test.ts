import { describe, it, expect, vi, beforeEach, afterEach } from "vite-plus/test";
import { renderHook, act, waitFor } from "@testing-library/react";
import { useLazyInit } from "../../hooks/use-lazy-init";

describe("useLazyInit", () => {
  let mockObserve: ReturnType<typeof vi.fn>;
  let mockDisconnect: ReturnType<typeof vi.fn>;
  let mockUnobserve: ReturnType<typeof vi.fn>;
  let intersectionCallback: (entries: { isIntersecting: boolean }[]) => void;
  let lastConstructorOptions: IntersectionObserverInit | undefined;

  beforeEach(() => {
    mockObserve = vi.fn();
    mockDisconnect = vi.fn();
    mockUnobserve = vi.fn();
    lastConstructorOptions = undefined;

    class MockIntersectionObserver {
      constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        intersectionCallback = callback as (entries: { isIntersecting: boolean }[]) => void;
        lastConstructorOptions = options;
      }
      observe = mockObserve;
      disconnect = mockDisconnect;
      unobserve = mockUnobserve;
    }
    globalThis.IntersectionObserver =
      MockIntersectionObserver as unknown as typeof IntersectionObserver;
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("should return true immediately when lazy mode is disabled (false)", () => {
    const element = document.createElement("div");

    const { result } = renderHook(() => useLazyInit(false));
    act(() => {
      result.current.ref(element);
    });

    expect(result.current.isInView).toBe(true);
    // Should not observe when lazy mode is disabled
    expect(mockObserve).not.toHaveBeenCalled();
  });

  it("should default to lazy mode disabled when options argument is omitted", () => {
    const element = document.createElement("div");

    const { result } = renderHook(() => useLazyInit());
    act(() => {
      result.current.ref(element);
    });

    expect(result.current.isInView).toBe(true);
    expect(mockObserve).not.toHaveBeenCalled();
  });

  // The public type forbids null, but a JS caller can still pass it (e.g.
  // useEcharts({ lazyInit: null }) — the `= false` default only fills undefined).
  // `typeof null === "object"`, so the option reads must not deref it: null is
  // treated like false (lazy disabled).
  it("treats null options like false (lazy disabled) instead of throwing", () => {
    const element = document.createElement("div");

    const { result } = renderHook(() => useLazyInit(null as unknown as boolean));
    act(() => {
      result.current.ref(element);
    });

    expect(result.current.isInView).toBe(true);
    expect(mockObserve).not.toHaveBeenCalled();
  });

  // A malformed IntersectionObserverInit (out-of-range threshold here) makes the
  // native constructor throw synchronously. Without the effect's try/catch this
  // would escape useEffect and tear down the React tree. It must instead degrade
  // to eager init (visible) — these values are type-valid, so TS callers hit it too.
  it("falls back to eager init (visible) instead of throwing on invalid options", () => {
    class ThrowingObserver {
      constructor(_cb: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        const t = options?.threshold;
        if (typeof t === "number" && (Number.isNaN(t) || t < 0 || t > 1)) {
          throw new RangeError("Failed to construct 'IntersectionObserver': invalid threshold.");
        }
      }
      observe = vi.fn();
      disconnect = vi.fn();
      unobserve = vi.fn();
    }
    globalThis.IntersectionObserver = ThrowingObserver as unknown as typeof IntersectionObserver;
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const element = document.createElement("div");

    const { result } = renderHook(() => useLazyInit({ threshold: 1.5 }));
    expect(() => {
      act(() => {
        result.current.ref(element);
      });
    }).not.toThrow();

    // Degraded to eager init: visible despite the construction failure.
    expect(result.current.isInView).toBe(true);
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it("should return false initially when lazy mode is enabled", () => {
    const element = document.createElement("div");

    const { result } = renderHook(() => useLazyInit(true));
    act(() => {
      result.current.ref(element);
    });

    // Initially false before intersection
    expect(result.current.isInView).toBe(false);
    expect(mockObserve).toHaveBeenCalledWith(element);
  });

  it("should return true when element intersects", async () => {
    const element = document.createElement("div");

    const { result } = renderHook(() => useLazyInit(true));
    act(() => {
      result.current.ref(element);
    });

    expect(result.current.isInView).toBe(false);

    // Simulate intersection
    act(() => {
      intersectionCallback([{ isIntersecting: true }]);
    });

    await waitFor(() => {
      expect(result.current.isInView).toBe(true);
    });

    // Should disconnect after becoming visible
    expect(mockDisconnect).toHaveBeenCalled();
  });

  // The observer queues one record per threshold crossing until its callback
  // task runs, so a single batch can start with a stale non-intersecting record
  // (e.g. the initial one) followed by the current intersecting one.
  it("should latch when a later record in a batch intersects", () => {
    const element = document.createElement("div");

    const { result } = renderHook(() => useLazyInit(true));
    act(() => {
      result.current.ref(element);
    });

    act(() => {
      intersectionCallback([{ isIntersecting: false }, { isIntersecting: true }]);
    });

    expect(result.current.isInView).toBe(true);
    expect(mockDisconnect).toHaveBeenCalled();
  });

  it("should not change state when element does not intersect", () => {
    const element = document.createElement("div");

    const { result } = renderHook(() => useLazyInit(true));
    act(() => {
      result.current.ref(element);
    });

    // Simulate non-intersection
    act(() => {
      intersectionCallback([{ isIntersecting: false }]);
    });

    expect(result.current.isInView).toBe(false);
    expect(mockDisconnect).not.toHaveBeenCalled();
  });

  it("should use default IntersectionObserver options", () => {
    const element = document.createElement("div");

    const { result } = renderHook(() => useLazyInit(true));
    act(() => {
      result.current.ref(element);
    });

    expect(mockObserve).toHaveBeenCalledWith(element);
    expect(lastConstructorOptions).toEqual({
      root: null,
      rootMargin: "50px",
      threshold: 0.1,
    });
  });

  it("should merge custom IntersectionObserver options", () => {
    const element = document.createElement("div");

    const { result } = renderHook(() => useLazyInit({ rootMargin: "100px", threshold: 0.5 }));
    act(() => {
      result.current.ref(element);
    });

    expect(mockObserve).toHaveBeenCalledWith(element);
    expect(lastConstructorOptions).toEqual({
      root: null,
      rootMargin: "100px",
      threshold: 0.5,
    });
  });

  it("should forward scrollMargin only when it is set", () => {
    const element = document.createElement("div");

    const { result, rerender } = renderHook(
      ({ scrollMargin }: { scrollMargin?: string }) => useLazyInit({ scrollMargin }),
      { initialProps: { scrollMargin: "200px" } as { scrollMargin?: string } },
    );
    act(() => {
      result.current.ref(element);
    });

    expect(lastConstructorOptions).toEqual({
      root: null,
      rootMargin: "50px",
      threshold: 0.1,
      scrollMargin: "200px",
    });

    // A new margin is a new observer; an unset one leaves the key out.
    rerender({ scrollMargin: undefined });
    expect(lastConstructorOptions).toEqual({ root: null, rootMargin: "50px", threshold: 0.1 });
  });

  it("should not recreate observer when threshold is an inline array across rerenders", () => {
    const element = document.createElement("div");

    let constructorCount = 0;
    class CountingObserver {
      constructor(_cb: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        constructorCount += 1;
        lastConstructorOptions = options;
      }
      observe = mockObserve;
      disconnect = mockDisconnect;
      unobserve = mockUnobserve;
    }
    globalThis.IntersectionObserver = CountingObserver as unknown as typeof IntersectionObserver;

    const { result, rerender } = renderHook(
      // Inline array literal — different reference every render
      () => useLazyInit({ threshold: [0, 0.5, 1] }),
    );
    act(() => {
      result.current.ref(element);
    });

    expect(constructorCount).toBe(1);
    expect(lastConstructorOptions?.threshold).toEqual([0, 0.5, 1]);

    rerender();
    rerender();

    expect(constructorCount).toBe(1);
  });

  it("should handle null ref", () => {
    const { result } = renderHook(() => useLazyInit(true));

    // Should not throw — without attaching the ref, no element is observed.
    expect(result.current.isInView).toBe(false);
    expect(mockObserve).not.toHaveBeenCalled();
  });

  it("should observe a replacement ref element before it is visible", async () => {
    const element1 = document.createElement("div");
    const element2 = document.createElement("div");

    const { result } = renderHook(() => useLazyInit(true));
    act(() => {
      result.current.ref(element1);
    });

    expect(mockObserve).toHaveBeenCalledWith(element1);

    act(() => {
      result.current.ref(element2);
    });

    await waitFor(() => {
      expect(mockObserve).toHaveBeenCalledWith(element2);
    });
    expect(mockDisconnect).toHaveBeenCalled();
  });

  it("should cleanup on unmount", () => {
    const element = document.createElement("div");

    const { result, unmount } = renderHook(() => useLazyInit(true));
    act(() => {
      result.current.ref(element);
    });

    unmount();

    expect(mockDisconnect).toHaveBeenCalled();
  });

  it("should handle empty object options as lazy mode enabled", () => {
    const element = document.createElement("div");

    const { result } = renderHook(() => useLazyInit({}));
    act(() => {
      result.current.ref(element);
    });

    expect(result.current.isInView).toBe(false);
    expect(mockObserve).toHaveBeenCalled();
  });

  it("should not re-observe once visible", async () => {
    const element = document.createElement("div");

    const { result, rerender } = renderHook(() => useLazyInit(true));
    act(() => {
      result.current.ref(element);
    });

    // Simulate intersection
    act(() => {
      intersectionCallback([{ isIntersecting: true }]);
    });

    await waitFor(() => {
      expect(result.current.isInView).toBe(true);
    });

    // Clear mocks and rerender
    mockObserve.mockClear();
    rerender();

    // Should not observe again since already visible
    expect(mockObserve).not.toHaveBeenCalled();
  });

  it("should become visible immediately when lazy mode is disabled after mount", async () => {
    const element = document.createElement("div");

    const { result, rerender } = renderHook(
      ({ lazyInit }: { lazyInit: boolean }) => useLazyInit(lazyInit),
      { initialProps: { lazyInit: true } },
    );
    act(() => {
      result.current.ref(element);
    });

    expect(result.current.isInView).toBe(false);

    rerender({ lazyInit: false });

    await waitFor(() => {
      expect(result.current.isInView).toBe(true);
    });
  });

  // React 19 callback-ref cleanup: the ref callback returns a function that
  // React invokes on detach (component unmount or ref-callback identity
  // change). The wrapper hook's cleanup must release the tracked element so
  // the underlying observer disconnects and no further state writes occur
  // against a possibly-unmounted component.
  it("releases the tracked element when the callback-ref cleanup runs", () => {
    const element = document.createElement("div");
    const { result } = renderHook(() => useLazyInit(true));

    let cleanup: (() => void) | undefined;
    act(() => {
      cleanup = result.current.ref(element) ?? undefined;
    });

    expect(typeof cleanup).toBe("function");
    expect(mockObserve).toHaveBeenCalledTimes(1);
    expect(mockObserve).toHaveBeenCalledWith(element);

    // Invoking the cleanup clears the tracked element; the underlying
    // useLazyInitForElement effect re-runs with element=null and disconnects
    // the observer (cleanup of the previous effect run).
    act(() => {
      cleanup?.();
    });

    expect(mockDisconnect).toHaveBeenCalled();
  });

  // An element attached in eager mode has initialized whatever the hook
  // gates. Enabling lazy mode afterwards must not re-defer (tear down) it —
  // like `<img loading>` switching eager→lazy after load.
  it("keeps an element attached in eager mode visible when lazy mode is enabled later", () => {
    const element = document.createElement("div");

    const { result, rerender } = renderHook(
      ({ lazyInit }: { lazyInit: boolean }) => useLazyInit(lazyInit),
      { initialProps: { lazyInit: false } },
    );
    act(() => {
      result.current.ref(element);
    });
    expect(result.current.isInView).toBe(true);

    rerender({ lazyInit: true });

    expect(result.current.isInView).toBe(true);
    expect(mockObserve).not.toHaveBeenCalled();
  });

  // Enabling lazy mode after mount must still install the observer: before an
  // element is attached nothing has initialized, so lazy mode can still defer.
  it("starts observing when lazy mode is enabled before an element is attached", async () => {
    const element = document.createElement("div");

    const { result, rerender } = renderHook(
      ({ lazyInit }: { lazyInit: boolean }) => useLazyInit(lazyInit),
      { initialProps: { lazyInit: false } },
    );
    expect(result.current.isInView).toBe(true);

    rerender({ lazyInit: true });
    act(() => {
      result.current.ref(element);
    });

    await waitFor(() => {
      expect(result.current.isInView).toBe(false);
    });
    expect(mockObserve).toHaveBeenCalledTimes(1);
    expect(mockObserve).toHaveBeenLastCalledWith(element);

    act(() => {
      intersectionCallback([{ isIntersecting: true }]);
    });
    expect(result.current.isInView).toBe(true);
  });
});
