import { useEffect, useLayoutEffect, useRef } from "react";
import type { AutoResizeOptions } from "../../types";
import { getCachedInstance, getReferenceCount } from "../../utils/instance-cache";
import { subscribeVisibilityResume } from "../../utils/visibility-coordinator";
import { reportEffectError } from "../../utils/error";

/**
 * Internal hook: ResizeObserver-based auto-resize, throttled to one resize per
 * animation frame (or per `throttle` milliseconds when set).
 * 内部 hook：基于 ResizeObserver 的自动 resize，默认每帧一次（设置 `throttle` 时为每个间隔一次）。
 */
export function useResizeObserver(
  element: HTMLElement | null,
  autoResize: boolean | AutoResizeOptions,
  onError?: (error: unknown) => void,
): void {
  // Not worth a memo cache, as in `useLazyInitForElement`.
  "use no memo";
  const enabled = autoResize !== false && autoResize != null;
  const settings = typeof autoResize === "object" && autoResize !== null ? autoResize : undefined;
  const throttle = settings?.throttle;
  // A positive finite number of milliseconds, else the per-frame default.
  const wait = typeof throttle === "number" && throttle > 0 && throttle < Infinity ? throttle : 0;
  const onResize = settings?.onResize;

  // Latest callbacks, read when a resize runs, so changing them never recreates
  // the observer (a ref, not `useEffectEvent`: see utils/error.ts).
  const latestRef = useRef({ onError, onResize });
  useLayoutEffect(() => {
    latestRef.current.onError = onError;
    latestRef.current.onResize = onResize;
  });

  useEffect(() => {
    if (!enabled || !element) return;

    let resizeObserver: ResizeObserver | undefined;
    let rafId: number | undefined;
    let timerId: ReturnType<typeof setTimeout> | undefined;

    const cancelPendingResize = (): void => {
      if (rafId !== undefined) {
        cancelAnimationFrame(rafId);
        rafId = undefined;
      }
      if (timerId !== undefined) {
        clearTimeout(timerId);
        timerId = undefined;
      }
    };

    // An immediate resize supersedes any still-pending one.
    const safeResize = (): void => {
      cancelPendingResize();
      try {
        const instance = getCachedInstance(element);
        // No hook holds it: React is hiding the subtree (a Suspense boundary
        // that suspended again keeps this effect connected) and the container
        // has no size to read. The reveal reports a size change of its own.
        if (!instance || getReferenceCount(element) === 0) return;
        // ECharts' resize() redraws with animations off, which ends an entry
        // animation that is still running — and an observer always reports
        // once right after observe(), with the size the chart was created at.
        // So zrender measures first (it resolves padding, fractional sizes and
        // fixed `initOpts` dimensions; a no-op at an unchanged size), and the
        // chart is only updated when its size really changed.
        const width = instance.getWidth();
        const height = instance.getHeight();
        instance.getZr().resize();
        if (instance.getWidth() === width && instance.getHeight() === height) return;
        instance.resize();
        latestRef.current.onResize?.();
      } catch (error) {
        reportEffectError(error, latestRef.current.onError, "ECharts resize failed:");
      }
    };

    try {
      resizeObserver = new ResizeObserver(() => {
        if (wait) {
          // Trailing throttle: the first change in an interval arms the timer,
          // later ones ride along, and the resize reads the final size.
          timerId ??= setTimeout(safeResize, wait);
          return;
        }
        cancelPendingResize();
        rafId = requestAnimationFrame(safeResize);
      });
      resizeObserver.observe(element);
    } catch (error) {
      reportEffectError(error, latestRef.current.onError, "ResizeObserver not available:");
    }

    // Browsers throttle requestAnimationFrame in hidden tabs, so a resize that
    // fired in the background may never reach the chart: resync when the tab is
    // visible again. One shared document listener serves all charts (see
    // visibility-coordinator).
    const unsubscribeVisibility = subscribeVisibilityResume(safeResize);

    // Unsubscribe first: it can't throw, so a failing disconnect (polyfills)
    // can't strand the shared document listener.
    return () => {
      cancelPendingResize();
      unsubscribeVisibility();
      resizeObserver?.disconnect();
    };
  }, [element, enabled, wait]);
}
