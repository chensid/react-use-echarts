/**
 * Dev-only warnings, each emitted once: dedup state is module-level, so repeated
 * renders and recreated instances don't repeat a warning.
 * dev-only 警告：去重状态为 module 级单例，同一情况只警告一次。
 *
 * Each helper checks NODE_ENV first: the production build defines it as
 * "production", so the guard folds to `if (true) return;` and the whole body,
 * warning text included, is dropped. With a `.has()` call leading the
 * condition, minifiers couldn't prove the early return unconditional.
 */

const warnedZeroSizeContainers = new WeakSet<HTMLElement>();
let warnedMissingRegistration = false;

export function warnZeroSizeContainer(element: HTMLElement): void {
  if (
    process.env.NODE_ENV === "production" ||
    process.env.NODE_ENV === "test" ||
    warnedZeroSizeContainers.has(element)
  ) {
    return;
  }

  try {
    const { width, height } = element.getBoundingClientRect();
    if (width > 0 && height > 0) return;
  } catch {
    // Best-effort: skip the warning where measuring throws (exotic environments).
    return;
  }

  warnedZeroSizeContainers.add(element);
  console.warn(
    "react-use-echarts: chart container has zero width or height during initialization. " +
      "Give the container an explicit size; <EChart /> defaults to height: 100%, " +
      "so its parent also needs an explicit height.",
  );
}

/**
 * What `echarts.init` throws when no renderer is registered: "Renderer
 * 'undefined' is not imported" from a development build of ECharts, a
 * minifier-mangled "<X> is not a constructor" from a production build, which
 * drops that check (e.g. a prebuilt ECharts loaded by an app in development).
 */
const MISSING_REGISTRATION = /is not imported|is not a constructor/;

/**
 * Hint for the most common modular-entry pitfall, rendering before any
 * chart/renderer/component is registered: ECharts' own error does not say how
 * to register them. Logged alongside the real error, not instead of it.
 * dev 专用：未注册图表/渲染器/组件时 init 会抛出异常，但 ECharts 的报错没有说明如何注册；
 * 此提示引导用户注册，与原错误一并输出。
 */
export function warnMissingRegistration(error: unknown): void {
  if (
    process.env.NODE_ENV === "production" ||
    process.env.NODE_ENV === "test" ||
    warnedMissingRegistration
  ) {
    return;
  }

  // A value that can't be stringified (a null-prototype object) skips the hint
  // rather than replacing the real error before it reaches onError.
  let text: string;
  try {
    text = String(error);
  } catch {
    return;
  }
  if (!MISSING_REGISTRATION.test(text)) return;

  warnedMissingRegistration = true;
  console.warn(
    "react-use-echarts: ECharts init failed. " +
      "This usually means no charts/renderers/components are registered yet. " +
      'Call registerEchartsFull() from "react-use-echarts/preset-full" at your app entry, ' +
      "or echarts.use([...]) selectively — both must run before the first useEcharts() render. " +
      'See the README "Register ECharts modules" section.',
  );
}

/**
 * Reset dev warning state (for testing). The WeakSet can't be cleared; its
 * entries go away with their elements.
 */
export function resetDevWarnings(): void {
  warnedMissingRegistration = false;
}
