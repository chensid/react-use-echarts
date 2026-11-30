import * as echarts from "echarts/core";
import type { BuiltinTheme } from "../types";
import { resetDevWarnings } from "../utils/dev-warnings";

/**
 * Hardcoded set of built-in theme names (no JSON dependency)
 * 内置主题名称硬编码集合（不依赖 JSON 数据）
 */
const BUILTIN_THEME_NAMES: ReadonlySet<string> = new Set<string>(["light", "dark", "macarons"]);

/**
 * Built-in names that work without the registry subpath. `echarts/core`
 * registers `"dark"` itself, and ECharts has no `"light"` theme, so that name
 * falls through to ECharts' default (light) theme. Only `"macarons"` ships as
 * JSON in `react-use-echarts/themes/registry`.
 * 无需 registry 子入口即可使用的内置主题：echarts/core 自带 "dark"；ECharts 没有
 * "light" 主题，该名称会回落到默认（浅色）主题。只有 "macarons" 需要注册。
 */
const NATIVE_BUILTIN_THEME_NAMES: ReadonlySet<string> = new Set<string>(["light", "dark"]);

/**
 * Names `echarts/core` registers itself, known without going through this library.
 * echarts/core 自身注册的主题名。
 */
const ECHARTS_NATIVE_THEME_NAMES: ReadonlySet<string> = new Set<string>(["default", "dark"]);

// Versioned: a v3 copy of this library keeps its own (differently shaped) state.
const THEME_STATE_KEY = "__react_use_echarts_theme_state_v4__";

/**
 * Registration state shared through a `globalThis` singleton, so two bundled
 * copies of this library agree on which names were registered (dev warnings
 * stay coherent across copies).
 * 通过 globalThis 单例共享的注册状态，使多份打包的库副本对已注册主题名保持一致。
 */
interface ThemeRegistryState {
  /** Built-in theme names registered via the registry subpath. */
  registeredBuiltinThemeNames: Set<BuiltinTheme>;
  /**
   * Names known to be registered via this library's API. Used by `isKnownTheme`
   * for dev-time validation. External `echarts.registerTheme(...)` calls are
   * invisible here — route through `registerCustomTheme` to suppress warnings.
   * 通过本库 API 注册过的主题名。外部直接调用 `echarts.registerTheme` 的名字不会被
   * 记录，若要消除 dev 警告请改用 `registerCustomTheme`。
   */
  knownThemeNames: Set<string>;
}

type ThemeGlobal = typeof globalThis & {
  [THEME_STATE_KEY]?: ThemeRegistryState;
};
const themeGlobal = globalThis as ThemeGlobal;
const state: ThemeRegistryState = (themeGlobal[THEME_STATE_KEY] ??= {
  registeredBuiltinThemeNames: new Set<BuiltinTheme>(),
  knownThemeNames: new Set<string>(),
});

/**
 * Check if a theme name is a built-in theme
 * 检查主题名是否为内置主题
 * @param themeName Theme name to check
 * @returns True if built-in theme
 */
export function isBuiltinTheme(themeName: string): themeName is BuiltinTheme {
  return BUILTIN_THEME_NAMES.has(themeName);
}

/**
 * Whether a theme name is built-in, registered by `echarts/core` itself
 * (`"default"`, `"dark"`), or registered through `registerCustomTheme`.
 * Names registered directly via `echarts.registerTheme` will return `false`.
 * 判断主题名是否为内置主题、echarts/core 自带主题，或通过 `registerCustomTheme`
 * 注册过。外部直接通过 `echarts.registerTheme` 注册的名称会返回 `false`。
 */
export function isKnownTheme(themeName: string): boolean {
  return (
    isBuiltinTheme(themeName) ||
    ECHARTS_NATIVE_THEME_NAMES.has(themeName) ||
    state.knownThemeNames.has(themeName)
  );
}

/**
 * Whether a built-in theme is usable: `"light"` / `"dark"` always are (ECharts 6
 * registers `"dark"`, and `"light"` falls through to its default theme),
 * `"macarons"` only after `registerBuiltinThemes()`.
 * Used internally for dev-time warnings without importing preset JSON.
 */
export function isBuiltinThemeRegistered(themeName: BuiltinTheme): boolean {
  return (
    NATIVE_BUILTIN_THEME_NAMES.has(themeName) || state.registeredBuiltinThemeNames.has(themeName)
  );
}

/**
 * Mark a built-in theme as registered by the optional registry entry.
 */
export function markBuiltinThemeRegistered(themeName: BuiltinTheme): void {
  state.registeredBuiltinThemeNames.add(themeName);
}

/**
 * Whether ECharts is known to hold a theme under this name: one of its own
 * (`"default"`, `"dark"`), or one registered through this library
 * (`registerCustomTheme`, `registerBuiltinThemes`). `false` does not mean
 * "unregistered" — a direct `echarts.registerTheme()` call is invisible here.
 * 判断 ECharts 是否确定注册了该主题名：自带主题或经由本库注册的主题。返回 `false` 不代表
 * 未注册（直接调用 `echarts.registerTheme()` 的名称在此不可见）。
 */
export function isThemeRegistered(themeName: string): boolean {
  return (
    ECHARTS_NATIVE_THEME_NAMES.has(themeName) ||
    state.knownThemeNames.has(themeName) ||
    state.registeredBuiltinThemeNames.has(themeName as BuiltinTheme)
  );
}

/**
 * Resolve the `theme` option to what ECharts takes: a theme name, a theme
 * object (ECharts clones it, so it is passed through unregistered), or `null`
 * for the default theme. The built-in `"light"` *is* the default theme unless
 * the app registered its own theme under that name with `registerCustomTheme`.
 * 将 theme 解析为 ECharts 接受的值：主题名、主题对象（ECharts 会克隆，无需注册）或 null
 *（默认主题）。内置 `"light"` 即默认主题，除非应用用 `registerCustomTheme` 以该名称注册了主题。
 */
export function resolveTheme(theme: unknown): string | object | null {
  // Public types forbid null, but JS callers can still pass it (typeof null is "object").
  if (theme == null) return null;
  if (typeof theme === "string") {
    return theme === "light" && !state.knownThemeNames.has(theme) ? null : theme;
  }
  return typeof theme === "object" ? theme : null;
}

const warnedThemeNames = new Set<string>();

/**
 * Warn about a theme name ECharts will ignore: a built-in that still needs
 * `registerBuiltinThemes()`, or a name this library has not seen registered.
 * dev 专用：对 ECharts 会忽略的主题名给出警告（未注册的内置主题，或本库未见过注册的名称）。
 */
export function warnUnknownTheme(theme: unknown): void {
  if (
    process.env.NODE_ENV === "production" ||
    process.env.NODE_ENV === "test" ||
    typeof theme !== "string" ||
    warnedThemeNames.has(theme)
  ) {
    return;
  }

  if (isBuiltinTheme(theme)) {
    if (isBuiltinThemeRegistered(theme)) return;
    warnedThemeNames.add(theme);
    console.warn(
      `react-use-echarts: built-in theme "${theme}" was not registered. ` +
        `Import registerBuiltinThemes() from "react-use-echarts/themes/registry" and call it once before using it ` +
        `("light" and "dark" need no registration). Unregistered themes are ignored by ECharts.`,
    );
  } else if (!isKnownTheme(theme)) {
    warnedThemeNames.add(theme);
    console.warn(
      `react-use-echarts: theme "${theme}" is not built-in and this library has not seen it registered. ` +
        `If you registered it with echarts.registerTheme(), it works as-is; registerCustomTheme() does the same and silences this warning. ` +
        `Otherwise check the name for typos: ECharts ignores unregistered themes.`,
    );
  }
}

/**
 * Register a custom theme
 * 注册自定义主题
 * @param themeName Theme name
 * @param themeConfig Theme configuration object
 */
export function registerCustomTheme(themeName: string, themeConfig: object): void {
  echarts.registerTheme(themeName, themeConfig);
  state.knownThemeNames.add(themeName);
}

/**
 * Reset registration state — test-only.
 * 重置注册状态，仅用于测试。
 *
 * @internal Test hook; not part of the public API.
 */
export function __resetThemeStateForTesting__(): void {
  state.knownThemeNames.clear();
  state.registeredBuiltinThemeNames.clear();
  warnedThemeNames.clear();
  resetDevWarnings();
}
