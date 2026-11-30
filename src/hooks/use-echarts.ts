import { use, useCallback, useMemo, useRef, useState } from "react";
import type { EChartsCoreOption } from "echarts/core";
import type {
  LoadingOption,
  RegisteredOption,
  UseEchartsOptions,
  UseEchartsReturn,
} from "../types";
import { EChartsContext } from "../context";
import { useLazyInitForElement } from "./use-lazy-init";
import { useChartCore } from "./internal/use-chart-core";
import { useDevicePixelRatioEpoch, usePrefersDark } from "./internal/use-media";
import { useResizeObserver } from "./internal/use-resize-observer";

/**
 * React hook for Apache ECharts integration
 * Apache ECharts React Hook
 *
 * Returns a callback ref to attach to the container element, plus a
 * reactive `instance` field and the imperative chart API.
 *
 * Options left `undefined` fall back to the nearest `<EChartsProvider>`.
 *
 * @example
 * ```tsx
 * const { ref, instance, setOption } = useEcharts({ option });
 * return <div ref={ref} style={{ width: 600, height: 400 }} />;
 * ```
 */
export function useEcharts<TOption extends EChartsCoreOption = RegisteredOption>(
  // `NoInfer`: the option type comes from the type argument or from `Register`,
  // never from the object passed in — inferring it would accept any shape.
  options: UseEchartsOptions<NoInfer<TOption>>,
): UseEchartsReturn<TOption> {
  const defaults = use(EChartsContext);

  // Named reads, not `...rest`: a rest copy keeps only own enumerable keys, so
  // getter-backed or inherited options would never reach the core.
  const lazyInit = options.lazyInit ?? defaults?.lazyInit;
  const autoResize = options.autoResize ?? defaults?.autoResize ?? true;
  const onError = options.onError ?? defaults?.onError;
  const renderer = options.renderer ?? defaults?.renderer;
  const initOpts = options.initOpts ?? defaults?.initOpts;
  const declaredTheme = options.theme ?? defaults?.theme;
  const followDevicePixelRatio =
    options.followDevicePixelRatio ?? defaults?.followDevicePixelRatio ?? false;

  // The one default that merges: a chart usually overrides a key or two of the
  // app-wide loading style. Memoized so an unchanged pair keeps its identity.
  const ownLoadingOption = options.loadingOption;
  const defaultLoadingOption = defaults?.loadingOption;
  const loadingOption = useMemo<LoadingOption | undefined>(
    () =>
      ownLoadingOption && defaultLoadingOption
        ? { ...defaultLoadingOption, ...ownLoadingOption }
        : (ownLoadingOption ?? defaultLoadingOption),
    [ownLoadingOption, defaultLoadingOption],
  );

  // "auto" follows the system color scheme: ECharts' own dark theme, or the default one.
  const prefersDark = usePrefersDark(declaredTheme === "auto");
  const theme = declaredTheme === "auto" ? (prefersDark ? "dark" : undefined) : declaredTheme;

  // React 19 callback ref with cleanup: receives the node on mount, the
  // returned cleanup runs on unmount (or before the next ref-callback
  // invocation when the node is replaced). The stable `useCallback`
  // identity prevents the cleanup/re-invoke from firing on every render.
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  // The node React has attached right now. `element` trails it by a render,
  // and by longer inside a suspended boundary, whose updates wait for it to
  // be revealed; useChartCore needs the current answer when it settles.
  const attachedRef = useRef<HTMLDivElement | null>(null);
  const ref = useCallback((node: HTMLDivElement | null) => {
    attachedRef.current = node;
    setElement(node);
    return () => {
      attachedRef.current = null;
      setElement(null);
    };
  }, []);

  const shouldInit = useLazyInitForElement(element, lazyInit);

  // The pixel ratio only matters to a canvas that sizes itself from the window's.
  const pixelRatioEpoch = useDevicePixelRatioEpoch(
    followDevicePixelRatio &&
      (renderer ?? "canvas") === "canvas" &&
      initOpts?.devicePixelRatio == null,
  );

  const chart = useChartCore(
    element,
    shouldInit,
    {
      option: options.option,
      theme,
      renderer,
      initOpts,
      setOptionOpts: options.setOptionOpts ?? defaults?.setOptionOpts,
      showLoading: options.showLoading,
      loadingOption,
      onEvents: options.onEvents,
      group: options.group,
      onError,
    },
    pixelRatioEpoch,
    attachedRef,
  );
  useResizeObserver(element, autoResize, onError);

  // `useChartCore` already returns a memoized object and `ref` is a stable
  // `useCallback`; spreading them into a bare literal would hand callers a new
  // identity every render and re-run a consumer's `useImperativeHandle` / effect
  // deps. Keep this `useMemo` even if React Compiler starts emitting a cache
  // here — the stability test depends on it.
  return useMemo(() => ({ ref, ...chart }), [ref, chart]);
}
