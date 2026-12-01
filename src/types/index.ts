import type {
  ECharts,
  EChartsCoreOption,
  ElementEvent,
  SetOptionOpts,
  EChartsInitOpts as RawEChartsInitOpts,
  Payload,
  ResizeOpts,
  ECElementEvent,
  SelectChangedEvent,
  HighlightPayload,
  DownplayPayload,
  AxisBreakChangedEvent,
} from "echarts/core";
// EChartsOption is the full pre-composed option type; only the full "echarts"
// package exports it (echarts/core ships ComposeOption / EChartsCoreOption).
import type { EChartsOption } from "echarts";
import type { ComponentPropsWithoutRef, ReactNode, RefCallback } from "react";

/**
 * Project-wide type registration, augmentable from consumer code. Declare the
 * option type that matches the ECharts modules your app registers, and every
 * `useEcharts` / `<EChart>` call is checked against it without a type argument:
 * 项目级类型注册，可由使用方通过 module augmentation 扩展。声明与已注册 ECharts 模块匹配的
 * option 类型后，所有 `useEcharts` / `<EChart>` 调用都会按它检查，无需逐处传类型参数：
 *
 * ```typescript
 * import type { ComposeOption } from "echarts/core";
 * import type { LineSeriesOption } from "echarts/charts";
 * import type { GridComponentOption } from "echarts/components";
 *
 * declare module "react-use-echarts" {
 *   interface Register {
 *     option: ComposeOption<LineSeriesOption | GridComponentOption>;
 *   }
 * }
 * ```
 */
export interface Register {}

/**
 * The option type every API defaults to: `Register["option"]` when the consumer
 * augmented it, otherwise the full `EChartsOption`.
 * 所有 API 默认使用的 option 类型：使用方声明了 `Register["option"]` 时取它，否则为完整的
 * `EChartsOption`。
 */
export type RegisteredOption = Register extends { option: infer TOption extends EChartsCoreOption }
  ? TOption
  : EChartsOption;

/**
 * Built-in theme names
 * 内置主题名称
 */
export type BuiltinTheme = "light" | "dark" | "macarons";

/**
 * Event handler signature. Default param type is `unknown`; known echarts
 * events (see `EChartsEventPayloadMap`) get their concrete payload type
 * inferred automatically via the `EChartsEvents` mapped type.
 * 事件处理函数签名。默认参数类型为 `unknown`；已知 echarts 事件的具体 payload 类型
 * 通过 `EChartsEvents` 自动推导，详见 `EChartsEventPayloadMap`。
 */
export type EChartsEventHandler<TParams = unknown> = (params: TParams) => void;

/**
 * Event configuration: shorthand function or full config object.
 * 事件配置：简写函数或完整配置对象。
 * @example
 * ```typescript
 * // Shorthand — `params` is auto-typed for known events:
 * onEvents={{ click: (params) => console.log(params.data) }}    // params: ECElementEvent
 * // Full config 完整写法:
 * onEvents={{ click: { handler: fn, query: 'series' } }}
 * ```
 */
export type EChartsEventConfig<TParams = unknown> =
  | EChartsEventHandler<TParams>
  | {
      readonly handler: EChartsEventHandler<TParams>;
      readonly query?: string | object;
      readonly context?: object;
    };

/** Legend selection state keyed by legend item name. 图例名称 → 是否选中。 */
type LegendSelectedMap = Record<string, boolean>;

/** One zoom range in a `datazoom` event. `datazoom` 事件中的一个缩放范围。 */
interface DataZoomEventRange {
  dataZoomId?: string;
  /** Start percentage, 0–100. */
  start?: number;
  /** End percentage, 0–100. */
  end?: number;
  startValue?: number | string | Date;
  endValue?: number | string | Date;
}

/**
 * Map known echarts event names to their payload types.
 * 将已知 echarts 事件名映射到对应的 payload 类型。
 *
 * Used by `EChartsEvents` to give handlers a concrete payload type at the
 * call site without consumers having to import echarts internal types.
 * Unlisted events fall through to the open index-signature fallback in
 * `EChartsEvents` (typed as `any`).
 *
 * Augmentable from consumer code:
 * 可由使用方进行 module augmentation 扩展：
 * ```typescript
 * declare module "react-use-echarts" {
 *   interface EChartsEventPayloadMap {
 *     "my-custom-action": { foo: number };
 *   }
 * }
 * ```
 */
export interface EChartsEventPayloadMap {
  // Mouse events (ZRElementEventName from zrender)
  click: ECElementEvent;
  dblclick: ECElementEvent;
  mousedown: ECElementEvent;
  mousemove: ECElementEvent;
  mouseup: ECElementEvent;
  mouseover: ECElementEvent;
  mouseout: ECElementEvent;
  globalout: ECElementEvent;
  contextmenu: ECElementEvent;

  // Selection lifecycle
  selectchanged: SelectChangedEvent;
  highlight: HighlightPayload;
  downplay: DownplayPayload;

  // Axis break
  axisbreakchanged: AxisBreakChangedEvent;

  // Legend (shapes from the ECharts events docs, checked against legendAction)
  legendselectchanged: { type: "legendselectchanged"; name: string; selected: LegendSelectedMap };
  legendselected: { type: "legendselected"; name: string; selected: LegendSelectedMap };
  legendunselected: { type: "legendunselected"; name: string; selected: LegendSelectedMap };
  legendselectall: { type: "legendselectall"; selected: LegendSelectedMap; legendIndex: number[] };
  legendinverseselect: {
    type: "legendinverseselect";
    selected: LegendSelectedMap;
    legendIndex: number[];
  };
  legendscroll: { type: "legendscroll"; scrollDataIndex: number; legendId?: string };

  // dataZoom: slider/toolbox zooms carry the range inline; inside (wheel/drag)
  // zooms arrive batched as `{ type, batch: [...] }`.
  datazoom: DataZoomEventRange & { type: "datazoom"; batch?: DataZoomEventRange[] };

  // Timeline
  timelinechanged: { type: "timelinechanged"; currentIndex: number };
  timelineplaychanged: { type: "timelineplaychanged"; playState: boolean };

  // Rendering lifecycle
  rendered: { elapsedTime: number };
  finished: undefined;
}

// zrender's pointer events (its `ElementEventName` without `globalout`),
// listed here because zrender is not a package the shipped types can import.
type ZRPointerEventName =
  | "click"
  | "dblclick"
  | "mousewheel"
  | "mouseout"
  | "mouseover"
  | "mouseup"
  | "mousedown"
  | "mousemove"
  | "contextmenu"
  | "drag"
  | "dragstart"
  | "dragend"
  | "dragenter"
  | "dragleave"
  | "dragover"
  | "drop";

/**
 * Payloads of the events of the zrender instance, by `zr:`-prefixed name.
 * Pointer events carry zrender's `ElementEvent`; the other two do not.
 * zrender 实例事件的 payload（以带 `zr:` 前缀的事件名索引）。指针事件为 zrender 的
 * `ElementEvent`，另外两个不是。
 */
export type ZREventPayloadMap = { [K in `zr:${ZRPointerEventName}`]: ElementEvent } & {
  /** The pointer left the chart; `event` is the DOM event zrender received. */
  "zr:globalout": { type: "globalout"; event: Event };
  /** A frame was painted. */
  "zr:rendered": { elapsedTime: number };
};

type KnownEChartsEvents = {
  [K in keyof EChartsEventPayloadMap]?: EChartsEventConfig<EChartsEventPayloadMap[K]>;
} & {
  [K in keyof ZREventPayloadMap]?: EChartsEventConfig<ZREventPayloadMap[K]>;
};

/**
 * Event configuration map for ECharts.
 * ECharts 事件配置映射。
 *
 * Known event names (see `EChartsEventPayloadMap`, and `ZREventPayloadMap` for
 * the `zr:`-prefixed zrender events) get their payload type inferred
 * automatically; unlisted names (custom events from `echarts.registerAction`)
 * fall back to the open index signature.
 * 已知事件名（见 `EChartsEventPayloadMap`，以及带 `zr:` 前缀的 zrender 事件对应的
 * `ZREventPayloadMap`）的 payload 类型自动推导；自定义事件（如通过 `echarts.registerAction`
 * 注册）回退到开放索引签名。
 *
 * @example
 * ```typescript
 * const events: EChartsEvents = {
 *   click: (params) => console.log(params.data),                  // params: ECElementEvent
 *   selectchanged: (params) => console.log(params.fromAction),    // params: SelectChangedEvent
 *   mouseover: { handler: (e) => console.log(e), query: "series" },
 * };
 * ```
 */
export interface EChartsEvents extends KnownEChartsEvents {
  // `zr:`-prefixed names bind on the underlying zrender instance
  // (`instance.getZr()`), which also reports events on blank areas of the
  // chart that ECharts' own mouse events skip — e.g. `"zr:click"`. `query`
  // does not apply to these. Their payloads are in `ZREventPayloadMap`.
  //
  // Open fallback for custom event names. `any` keeps the index-signature
  // variance compatible with the typed known events above; consumers can
  // narrow per-event with an explicit handler parameter type.
  [eventName: string]: EChartsEventConfig<any> | undefined;
}

/**
 * Return type for `useLazyInit` — a callback ref plus a reactive
 * visibility flag. Attach `ref` to the element you want to lazy-init,
 * then gate work on `isInView`.
 * `useLazyInit` 返回类型：callback ref + 响应式可见性标志。
 *
 * @example
 * ```tsx
 * const { ref, isInView } = useLazyInit({ rootMargin: "100px" });
 * return <div ref={ref}>{isInView ? <Chart /> : null}</div>;
 * ```
 */
export interface UseLazyInitReturn {
  /** Callback ref to attach to the element you want to lazily initialize. */
  ref: RefCallback<Element>;
  /**
   * Whether eager mode is active, or the hook has latched: the element intersected
   * once, or was attached while eager mode was active.
   */
  isInView: boolean;
}

/**
 * ECharts initialization options passed to echarts.init()
 * 传递给 echarts.init() 的初始化选项
 *
 * Derived from ECharts' own type, excluding `renderer` (separate hook param)
 * and `ssr` (not applicable in React hook context).
 * 派生自 ECharts 官方类型，排除 renderer（Hook 独立参数）和 ssr（Hook 场景不适用）。
 *
 * @see https://echarts.apache.org/en/api.html#echarts.init
 */
export type EChartsInitOpts = Omit<RawEChartsInitOpts, "renderer" | "ssr">;

/**
 * Loading animation options for ECharts
 * ECharts 加载动画选项
 * @see https://echarts.apache.org/en/api.html#echartsInstance.showLoading
 */
export interface LoadingOption {
  /** Loading text. Default: 'loading' */
  text?: string;
  /** Loading animation color. ECharts 6.1 default: '#5070dd' */
  color?: string;
  /** Text color. ECharts 6.1 default: '#3c3c41' */
  textColor?: string;
  /** Mask background color. Default: 'rgba(255,255,255,0.8)' */
  maskColor?: string;
  /** Z-level of the loading component. Default: 0 */
  zlevel?: number;
  /** Font size. Default: 12 */
  fontSize?: number;
  /** Whether to show spinner. Default: true */
  showSpinner?: boolean;
  /** Spinner radius. Default: 10 */
  spinnerRadius?: number;
  /** Spinner line width. Default: 5 */
  lineWidth?: number;
  /** Font weight. Default: 'normal' */
  fontWeight?: string | number;
  /** Font style. Default: 'normal' */
  fontStyle?: string;
  /** Font family. Default: 'sans-serif' */
  fontFamily?: string;
  /** Extensibility for custom loading types */
  [key: string]: unknown;
}

/**
 * Auto-resize settings (the object form of `autoResize`).
 * 自动 resize 配置（`autoResize` 的对象形式）。
 */
export interface AutoResizeOptions {
  /**
   * Minimum interval between resizes, in milliseconds. A burst of container
   * size changes produces one trailing resize per interval. Unset or `0` keeps
   * the default of one resize per animation frame.
   * 两次 resize 之间的最小间隔（毫秒）；连续的尺寸变化在每个间隔内只触发一次（尾部）。
   * 未设置或为 `0` 时保持默认的每帧一次。
   */
  throttle?: number;
  /**
   * Called after the chart was resized by the observer (or by the foreground
   * resync), which happens only when its size changed. Not called for
   * imperative `resize()` calls.
   * 图表被自动 resize 之后调用（仅在尺寸确实变化时发生）；命令式 `resize()` 不会触发。
   */
  onResize?: () => void;
}

/**
 * Server-side placeholder settings for `<EChart ssr>`.
 * `<EChart ssr>` 的服务端占位图配置。
 */
export interface EChartSSROptions {
  /** Width of the server-rendered SVG, in pixels. 服务端 SVG 的宽度（像素）。 */
  width: number;
  /** Height of the server-rendered SVG, in pixels. 服务端 SVG 的高度（像素）。 */
  height: number;
}

/**
 * Configuration options for useEcharts hook
 * useEcharts hook 的配置选项
 *
 * @typeParam TOption The option type; defaults to `RegisteredOption`
 * (`Register["option"]` when augmented, else `EChartsOption`).
 */
export interface UseEchartsOptions<TOption extends EChartsCoreOption = RegisteredOption> {
  /**
   * ECharts configuration options. Treated as the chart's **complete** state:
   * a series, component or nested key that is gone from a new `option`
   * reference is removed from the chart (see `setOptionOpts`).
   * ECharts 配置项，被视为图表的**完整**状态：新的 `option` 引用里消失的 series、组件或
   * 嵌套字段会从图表上移除（见 `setOptionOpts`）。
   */
  option: TOption;

  /**
   * Theme. Accepts one of:
   * - a built-in name: `"light" | "dark" | "macarons"` (`"light"` is ECharts'
   *   default theme)
   * - `"auto"`: `"dark"` when the system prefers a dark color scheme
   *   (`prefers-color-scheme`), the default theme otherwise; follows changes live
   * - any theme name already registered via `registerCustomTheme()` or `echarts.registerTheme()`
   *   — unknown strings fall back to the default theme (dev builds warn once for names this
   *   library has not seen registered; production never checks for typos)
   * - a custom theme config object (deduplicated by its `JSON.stringify` output, so
   *   property order matters)
   * - omit the field for the default theme
   *
   * A theme change is applied to the live instance with `setTheme()` — the
   * instance is kept, and the current `option` is re-applied in full.
   *
   * 主题。可为：
   * - 内置主题名：`"light" | "dark" | "macarons"`（`"light"` 即 ECharts 默认主题）
   * - `"auto"`：系统偏好深色（`prefers-color-scheme`）时为 `"dark"`，否则为默认主题，并实时跟随
   * - 已通过 `registerCustomTheme()` 或 `echarts.registerTheme()` 注册过的任意主题名
   *   —— 未知字符串会回退到默认主题（开发环境对本库未见过注册的名称警告一次；生产环境不检查拼写）
   * - 自定义主题配置对象（按 `JSON.stringify` 结果去重，属性顺序会影响结果）
   * - 省略字段表示默认主题
   *
   * 主题变化通过 `setTheme()` 应用到现有实例：实例保留，当前 `option` 整体重新应用。
   */
  theme?: BuiltinTheme | "auto" | (string & {}) | object;

  /**
   * Renderer type
   * 渲染器类型
   * @default 'canvas'
   */
  renderer?: "canvas" | "svg";

  /**
   * Lazy initialization: only init when container enters viewport
   * 懒加载：仅当容器进入视口时初始化
   * @default false
   */
  lazyInit?: boolean | IntersectionObserverInit;

  /**
   * Chart group ID for linkage
   * 图表组 ID，用于联动
   */
  group?: string;

  /**
   * Options for the `setOption` calls the hook makes. Compared by value (keyed
   * by its `JSON.stringify` output, so property order matters): an inline
   * object with the same value does not re-run `setOption`; a changed value
   * re-applies the current `option`.
   *
   * Leave `notMerge` and `replaceMerge` unset to let the hook derive them: it
   * compares each new `option` with the previous one and picks a plain merge,
   * a `replaceMerge` of the component types that lost items, or `notMerge`
   * when a merge could not remove what the new option dropped. Setting either
   * of them turns that off and passes this object through as-is.
   *
   * hook 发起的 `setOption` 调用所用的选项。按值比较（以 `JSON.stringify` 输出为 key，
   * 属性顺序会影响结果）：值相同的内联对象不会重新调用 `setOption`，值变化时会重新应用
   * 当前 `option`。
   *
   * 不设置 `notMerge` 与 `replaceMerge` 时由 hook 推导：对比新旧 `option`，选择普通合并、
   * 对丢失条目的组件类型做 `replaceMerge`，或在合并无法移除被删内容时使用 `notMerge`。
   * 显式设置其中任意一个会关闭推导，原样透传。
   */
  setOptionOpts?: SetOptionOpts;

  /**
   * Whether to show loading state
   * 是否显示加载状态
   * @default false
   */
  showLoading?: boolean;

  /**
   * Loading options
   * 加载配置项
   * @see https://echarts.apache.org/en/api.html#echartsInstance.showLoading
   */
  loadingOption?: LoadingOption;

  /**
   * Event configurations
   * 事件配置
   */
  onEvents?: EChartsEvents;

  /**
   * Whether to automatically resize chart when container size changes. Pass an
   * object to throttle the resizes or to be notified after each one.
   * 容器尺寸变化时是否自动 resize；传入对象可设置节流间隔或在每次 resize 后收到回调。
   * @default true
   */
  autoResize?: boolean | AutoResizeOptions;

  /**
   * ECharts init options (devicePixelRatio, locale, width, height, useDirtyRect, useCoarsePointer, pointerSize)
   * ECharts 初始化选项
   * Note: Changing these requires instance recreation
   */
  initOpts?: EChartsInitOpts;

  /**
   * Recreate the chart when `window.devicePixelRatio` changes (the window moved
   * to a display with a different density, or the page was zoomed), so a canvas
   * chart stays sharp. ECharts cannot change the pixel ratio of a live
   * instance, so this disposes and re-initializes it: imperative and
   * interaction state (zoom, legend selection, appended data) is lost. Applies
   * to the canvas renderer when `initOpts.devicePixelRatio` is unset.
   * 在 `window.devicePixelRatio` 变化（窗口移到不同像素密度的屏幕，或页面缩放）时重建图表，
   * 使 canvas 图表保持清晰。ECharts 无法修改现有实例的像素比，因此会销毁并重新初始化：
   * 命令式与交互状态（缩放、图例选择、追加的数据）会丢失。仅对 canvas 渲染器且未设置
   * `initOpts.devicePixelRatio` 时生效。
   * @default false
   */
  followDevicePixelRatio?: boolean;

  /**
   * Error handler for chart operations (init, setOption, etc.)
   * 图表操作（init、setOption 等）的错误处理回调
   * Without this: failures inside React effects are logged via console.error,
   * while imperative methods (setOption, dispatchAction, …) rethrow.
   * 未提供时：React effect 内部失败通过 console.error 输出，
   * 命令式方法（setOption、dispatchAction 等）失败则直接重新抛出。
   */
  onError?: (error: unknown) => void;
}

/**
 * Chart defaults supplied by `<EChartsProvider>`. A chart's own option wins
 * whenever it is not `undefined`; `loadingOption` is the exception and is
 * merged key by key (provider first, chart on top).
 * `<EChartsProvider>` 提供的图表默认值。图表自身的选项只要不是 `undefined` 就整体覆盖；
 * `loadingOption` 例外，按 key 浅合并（provider 在下，图表在上）。
 */
export type EChartsDefaults = Pick<
  UseEchartsOptions,
  | "theme"
  | "renderer"
  | "lazyInit"
  | "setOptionOpts"
  | "loadingOption"
  | "autoResize"
  | "initOpts"
  | "followDevicePixelRatio"
  | "onError"
>;

/**
 * Props for `<EChartsProvider>`: the defaults plus `children`.
 * `<EChartsProvider>` 的属性：默认值加 `children`。
 */
export interface EChartsProviderProps extends EChartsDefaults {
  children?: ReactNode;
}

/**
 * Return type for useEcharts hook
 * useEcharts hook 的返回类型
 *
 * Prefer the declarative props (`option`, `theme`, `showLoading`, etc.) over
 * imperative methods. The methods here are the ones the hook has to see —
 * they change what is on the chart, so the hook tracks them against the
 * declarative `option`. Everything else (image export, coordinate conversion,
 * `getOption`, …) is on the live `instance`.
 * 优先使用声明式 props（option、theme、showLoading 等）。这里的方法是 hook 必须知情的
 * 那几个（它们会改变图表内容，hook 需要据此与声明式 `option` 对账）；其余能力（导出图片、
 * 坐标转换、`getOption` 等）直接使用 `instance`。
 *
 * All methods are no-ops when the instance is not yet initialized. When the
 * instance throws, errors are routed through `onError` if provided; otherwise
 * the error is rethrown.
 * 所有方法在实例未初始化时为 no-op。实例抛出错误时：提供 onError 时路由给它，否则直接
 * 重新抛出。
 */
export interface UseEchartsReturn<TOption extends EChartsCoreOption = RegisteredOption> {
  /**
   * Callback ref to attach to the chart container element.
   * 用于挂载到图表容器元素上的 callback ref。
   * @example
   * ```tsx
   * const { ref } = useEcharts({ option });
   * return <div ref={ref} style={{ width: "100%", height: 400 }} />;
   * ```
   */
  ref: RefCallback<HTMLDivElement>;

  /**
   * The live ECharts instance, or `undefined` before initialization
   * completes / after disposal. Reactive — components re-render when the
   * instance is created or torn down, so downstream effects can subscribe
   * via `useEffect([instance])`. Use it for everything the hook does not wrap:
   * `instance?.getDataURL()`, `instance?.convertToPixel(…)`, `instance?.getOption()`.
   * 当前 ECharts 实例；初始化未完成或已销毁时为 undefined。响应式 —
   * 实例创建/销毁会触发 re-render，下游 effect 可通过 `useEffect([instance])` 订阅。
   * hook 未封装的能力都通过它调用：`instance?.getDataURL()`、`instance?.convertToPixel(…)` 等。
   */
  instance: ECharts | undefined;

  /**
   * Function to update chart options (a plain ECharts merge unless `opts` or
   * the `setOptionOpts` prop say otherwise). The result survives unrelated
   * re-renders and lasts until the next real prop change (a new `option`
   * reference or a changed `setOptionOpts` / `theme` value), which rebuilds the
   * chart from the declarative option.
   * 动态更新配置（默认是普通的 ECharts 合并，除非 `opts` 或 `setOptionOpts` 另有指定）。
   * 结果不受无关的重新渲染影响，保留到下一次真实的 prop 变化（新的 `option` 引用，或
   * `setOptionOpts` / `theme` 值变化），届时按声明式 option 重建图表。
   */
  setOption: (option: TOption, opts?: SetOptionOpts) => void;

  /**
   * Manually trigger resize. When opts is provided, ECharts uses it to override
   * the auto-detected container size and animation settings.
   * 手动触发 resize。传入 opts 时可覆盖自动测量的尺寸与动画。
   * @see https://echarts.apache.org/en/api.html#echartsInstance.resize
   */
  resize: (opts?: ResizeOpts) => void;

  /**
   * Dispatch an ECharts action (e.g. highlight, downplay, showTip).
   * No-op when the instance is not initialized.
   * 派发 ECharts 动作（如 highlight、downplay、showTip）。实例未初始化时为 no-op。
   * Errors are routed through `onError` if provided; otherwise rethrown.
   * @see https://echarts.apache.org/en/api.html#echartsInstance.dispatchAction
   */
  dispatchAction: (
    payload: Payload,
    opt?: boolean | { silent?: boolean; flush?: boolean | undefined },
  ) => void;

  /**
   * Clear current chart content. No-op when the instance is not initialized.
   * The chart stays blank until the next real prop change.
   * 清空当前图表内容。实例未初始化时为 no-op。图表保持空白，直到下一次真实的 prop 变化。
   * @see https://echarts.apache.org/en/api.html#echartsInstance.clear
   */
  clear: () => void;

  /**
   * Append data to a series; useful for streaming. The appended data survives
   * unrelated re-renders; the next real prop change (a new `option` reference
   * or a changed `setOptionOpts` / `theme` value) rebuilds the chart from the
   * declarative option.
   * 向 series 追加数据，常用于流式更新。追加的数据不受无关的重新渲染影响；下一次真实的
   * prop 变化（新的 `option` 引用，或 `setOptionOpts` / `theme` 值变化）会按声明式 option
   * 重建图表。
   * @see https://echarts.apache.org/en/api.html#echartsInstance.appendData
   */
  appendData: (params: Parameters<ECharts["appendData"]>[0]) => void;
}

/**
 * Imperative handle exposed by `<EChart ref={…} />`.
 * Mirrors `UseEchartsReturn` without the `ref` field — the component
 * manages its own container ref internally, so consumers should not be
 * able to reassign the chart's DOM element through the imperative handle.
 * EChart 组件 imperative handle 的类型：与 useEcharts 返回值一致，但不包含 `ref` 字段
 *（组件内部自管容器 ref，外部不应通过 handle 重定向 DOM 元素）。
 */
export type EChartHandle<TOption extends EChartsCoreOption = RegisteredOption> = Omit<
  UseEchartsReturn<TOption>,
  "ref"
>;

/**
 * Props for the EChart declarative component. Accepts every chart option plus
 * native `div` attributes such as `id`, `role`, `aria-*`, `data-*`, `tabIndex`
 * and DOM event handlers. `children` and `dangerouslySetInnerHTML` are
 * intentionally excluded because ECharts owns the container contents;
 * conflicting native names (notably `onError`) retain their chart-option meaning.
 *
 * EChart 声明式组件的属性。除全部图表选项外，也接受 `id`、`role`、`aria-*`、
 * `data-*`、`tabIndex` 和 DOM 事件等原生 div 属性。由于 ECharts 自行管理容器内容，
 * `children` 和 `dangerouslySetInnerHTML` 被有意排除；冲突名称（尤其是 `onError`）
 * 保持图表选项语义。
 */
export type EChartProps<TOption extends EChartsCoreOption = RegisteredOption> =
  UseEchartsOptions<TOption> &
    Omit<
      ComponentPropsWithoutRef<"div">,
      keyof UseEchartsOptions | "children" | "dangerouslySetInnerHTML"
    > & {
      /**
       * Server-render the chart as an SVG placeholder inside the container, so
       * the HTML already shows it; on the client the live chart takes over the
       * same container once it initializes (with `lazyInit`, once it scrolls
       * into view). The SVG renderer must be registered wherever the server
       * render runs. Read once, on the first render.
       * 在服务端把图表渲染为容器内的 SVG 占位图，HTML 里即可看到图表；客户端实例初始化后
       * 在同一容器内接管（配合 `lazyInit` 时为滚动进入视口后）。服务端渲染所在环境必须注册
       * SVG 渲染器。仅在首次渲染时读取。
       */
      ssr?: EChartSSROptions;
      children?: never;
      dangerouslySetInnerHTML?: never;
    };
