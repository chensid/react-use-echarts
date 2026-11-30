import { use } from "react";
import { EChartsContext } from "../context";
import type { EChartsDefaults, EChartsProviderProps } from "../types";

/**
 * Supplies default chart options to every `useEcharts` / `<EChart>` below it,
 * so app-wide settings (theme, renderer, loading style, error reporting, …)
 * are stated once. A chart's own option wins whenever it is not `undefined`;
 * `loadingOption` is merged key by key instead. Providers nest: an inner one
 * only overrides the defaults it sets.
 * 为其下所有 `useEcharts` / `<EChart>` 提供默认图表选项，应用级设置（主题、渲染器、加载样式、
 * 错误上报等）只需声明一次。图表自身的选项只要不是 `undefined` 就覆盖默认值；`loadingOption`
 * 改为按 key 合并。provider 可嵌套：内层只覆盖它自己设置的默认值。
 *
 * @example
 * ```tsx
 * <EChartsProvider theme="auto" renderer="svg" onError={reportError}>
 *   <Dashboard />
 * </EChartsProvider>
 * ```
 */
export function EChartsProvider({
  children,
  theme,
  renderer,
  lazyInit,
  setOptionOpts,
  loadingOption,
  autoResize,
  initOpts,
  followDevicePixelRatio,
  onError,
}: EChartsProviderProps) {
  const parent = use(EChartsContext);
  const value: EChartsDefaults = {
    theme: theme ?? parent?.theme,
    renderer: renderer ?? parent?.renderer,
    lazyInit: lazyInit ?? parent?.lazyInit,
    setOptionOpts: setOptionOpts ?? parent?.setOptionOpts,
    loadingOption:
      parent?.loadingOption && loadingOption
        ? { ...parent.loadingOption, ...loadingOption }
        : (loadingOption ?? parent?.loadingOption),
    autoResize: autoResize ?? parent?.autoResize,
    initOpts: initOpts ?? parent?.initOpts,
    followDevicePixelRatio: followDevicePixelRatio ?? parent?.followDevicePixelRatio,
    onError: onError ?? parent?.onError,
  };
  return <EChartsContext value={value}>{children}</EChartsContext>;
}
