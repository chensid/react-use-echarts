import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const DARK_QUERY = "(prefers-color-scheme: dark)";

// `matchMedia` is missing in some non-browser DOM environments (e.g. jsdom).
const canMatchMedia = (): boolean => typeof matchMedia === "function";

const unsubscribed = (): void => {};

function subscribeDark(onChange: () => void): () => void {
  if (!canMatchMedia()) return unsubscribed;
  const media = matchMedia(DARK_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

const readDark = (): boolean => canMatchMedia() && matchMedia(DARK_QUERY).matches;
const subscribeNothing = (): (() => void) => unsubscribed;
const readFalse = (): boolean => false;

/**
 * Whether the system prefers a dark color scheme, live. Subscribes only while
 * `enabled`; otherwise (and on the server) the result is `false`.
 * 系统是否偏好深色配色（实时）。仅在 `enabled` 时订阅；否则（以及服务端）返回 `false`。
 */
export function usePrefersDark(enabled: boolean): boolean {
  return useSyncExternalStore(
    enabled ? subscribeDark : subscribeNothing,
    enabled ? readDark : readFalse,
    readFalse,
  );
}

/**
 * The pixel ratio zrender would pick for a canvas, read now. zrender reads it
 * once, when its module loads (same expression), so a chart created after the
 * ratio changed still gets the old one unless it is told.
 * zrender 为 canvas 选用的像素比（即时读取）。zrender 只在模块加载时读取一次，因此像素比
 * 变化之后创建的图表仍会沿用旧值，除非显式传入。
 */
export const currentPixelRatio = (): number => Math.max(window.devicePixelRatio || 1, 1);

/**
 * A counter that goes up each time `window.devicePixelRatio` changes while
 * `enabled`, and `undefined` otherwise. It counts changes rather than exposing
 * the ratio, so the value a chart was initialized with — including a
 * server-rendered guess — never reads as a change by itself.
 * 每当 `window.devicePixelRatio` 变化（且 `enabled`）时递增的计数器，未启用时为 `undefined`。
 * 只计变化次数而不暴露像素比本身，因此图表初始化时所用的值不会被当作一次变化。
 */
export function useDevicePixelRatioEpoch(enabled: boolean): number | undefined {
  const [epoch, setEpoch] = useState(0);
  // The ratio the last query was armed for. Survives a disconnect (React hides
  // the subtree, `enabled` goes off), during which a change is not reported.
  const armedRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!enabled || !canMatchMedia()) return;

    // Changed while nothing was listening: count it now.
    const missed = armedRef.current !== undefined && armedRef.current !== window.devicePixelRatio;

    // A `resolution` query only reports leaving the ratio it was created for,
    // so each change re-arms a query for the new ratio.
    const arm = (): MediaQueryList => {
      armedRef.current = window.devicePixelRatio;
      const query = matchMedia(`(resolution: ${armedRef.current}dppx)`);
      query.addEventListener("change", onChange);
      return query;
    };
    const onChange = (): void => {
      setEpoch((value) => value + 1);
      media.removeEventListener("change", onChange);
      media = arm();
    };
    let media = arm();
    if (missed) setEpoch((value) => value + 1);

    return () => media.removeEventListener("change", onChange);
  }, [enabled]);

  return enabled ? epoch : undefined;
}
