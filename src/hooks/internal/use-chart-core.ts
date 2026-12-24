import { useEffect, useMemo, useRef, useState, useLayoutEffect } from "react";
import * as echarts from "echarts/core";
import type { ECharts, EChartsCoreOption, SetOptionOpts } from "echarts/core";
import type {
  EChartsEvents,
  UseEchartsOptions,
  UseEchartsReturn,
  LoadingOption,
} from "../../types";
import {
  acquireCachedInstance,
  setCachedInstance,
  releaseCachedInstance,
  settleCachedInstance,
} from "../../utils/instance-cache";
import { updateGroup } from "../../utils/connect";
import { isThemeRegistered, resolveTheme, warnUnknownTheme } from "../../themes";
import { shallowEqual } from "../../utils/shallow-equal";
import { computeStableKey } from "../../utils/stable-key";
import { warnMissingRegistration, warnZeroSizeContainer } from "../../utils/dev-warnings";
import { reportEffectError, routeImperativeError } from "../../utils/error";
import { buildSignature, planUpdate, type OptionSignature } from "../../utils/update-plan";
import { bindEvents, bindingsMatch, unbindEvents, type BoundEvents } from "./event-utils";
import { currentPixelRatio } from "./use-media";

// --- Types ---

interface LastApplied {
  option: EChartsCoreOption;
  /** `computeStableKey` of the `setOptionOpts` declared with `option`. */
  optsKey: string | null;
}

interface LastLoading {
  showLoading: boolean;
  loadingOption: LoadingOption | undefined;
}

type ChartCoreConfig = Omit<
  UseEchartsOptions<EChartsCoreOption>,
  "lazyInit" | "autoResize" | "followDevicePixelRatio"
>;

/**
 * Values read at call time rather than captured by an effect, synced by a
 * layout effect every render (a ref, not `useEffectEvent`: see utils/error.ts):
 *   - `onError`: routes every failure — effects via `reportEffectError`,
 *     imperative calls via `routeImperativeError`
 *   - `setOptionOpts`: merged with caller-supplied opts in imperative setOption
 *   - `onEvents`: read by the event proxies when ECharts fires (an event can
 *     fire from a consumer's render, where calling `useEffectEvent` throws)
 */
interface ImperativeLatest {
  setOptionOpts: SetOptionOpts | undefined;
  onError: ((e: unknown) => void) | undefined;
  onEvents: EChartsEvents | undefined;
}

/**
 * What this hook knows about the chart it drives. One mutable object in a ref,
 * never read during render. Every `last*` field records the last *attempted*
 * input — in a `finally`, even when the call throws — so a sync step dedups a
 * known-bad call instead of replaying it and firing onError twice; a new prop
 * value still retries.
 *
 * The record outlives a release: when React hides the subtree and shows it
 * again, the lifecycle effect gets the same instance back (see instance-cache)
 * and only applies what changed while it was hidden.
 */
interface ChartState {
  /**
   * The instance this hook holds a cache reference to. The sync effects and
   * imperative methods act only through it: on an element another hook also
   * uses, the cached instance isn't ours until our own lifecycle effect has
   * acquired it (a deferred lazyInit hook must not write to, bind on, or group
   * someone else's chart).
   */
  owned: ECharts | undefined;
  /** The instance last held, kept after release to recognize a revive. */
  last: ECharts | undefined;
  /** Last declarative option + opts attempted. Imperative calls don't touch it. */
  applied: LastApplied | null;
  /**
   * Shape of the option the chart is known to show, for planning the next
   * update. `undefined`: nothing to compare with, and a plain merge is exact
   * (a new or cleared chart). `null`: the chart drifted from anything the hook
   * can vouch for (an imperative write, a failed or hand-tuned `setOption`),
   * so the next declarative update rebuilds it.
   */
  signature: OptionSignature | null | undefined;
  /** `computeStableKey` of the theme the instance shows. */
  themeKey: string | null;
  loading: LastLoading | null;
  /**
   * The group this hook last assigned. Deduped against this, not the
   * runtime-writable `instance.group` (a consumer mutating that would desync
   * groupMembers), and recording it after a partial move keeps the next switch
   * from removeFromGroup-ing a stale id.
   */
  group: string | undefined;
  /** Proxies currently bound (undefined when none). */
  bound: BoundEvents | undefined;
}

/** The declarative inputs a sync step works from. */
interface Declared {
  option: EChartsCoreOption;
  setOptionOpts: SetOptionOpts | undefined;
  optsKey: string | null;
  theme: unknown;
  themeKey: string | null;
}

type Report = (error: unknown, message: string) => void;

// `ref` is owned by the outer `useEcharts` (callback-ref + cleanup lives
// there); useChartCore returns everything else from the public surface.
type ChartCoreReturn = Omit<UseEchartsReturn<EChartsCoreOption>, "ref">;

// --- Sync steps (shared by the lifecycle effect and the per-prop effects) ---

function isObject(value: unknown): value is object {
  return typeof value === "object" && value !== null;
}

function optionIsCurrent(state: ChartState, declared: Declared): boolean {
  const applied = state.applied;
  return applied?.option === declared.option && applied.optsKey === declared.optsKey;
}

/**
 * Apply the declarative option so the chart shows exactly that option. Unless
 * `setOptionOpts` sets `notMerge` / `replaceMerge` itself, the flags come from
 * comparing the option's shape with the previous one (see utils/update-plan):
 * a plain merge when nothing was removed, otherwise the smallest update that
 * also removes what the new option dropped.
 */
function applyOption(state: ChartState, instance: ECharts, declared: Declared, report: Report) {
  const { option, setOptionOpts } = declared;
  try {
    let opts = setOptionOpts;
    let signature: OptionSignature | null = null;
    if (
      setOptionOpts?.notMerge === undefined &&
      setOptionOpts?.replaceMerge === undefined &&
      isObject(option)
    ) {
      signature = buildSignature(option);
      const previous = state.signature;
      if (previous === null) {
        // `$action` targets the existing graphic tree, so it is never reset;
        // the rebuild is owed to the first option without it.
        if (signature.hasAction) signature.owesReset = true;
        else opts = { ...setOptionOpts, notMerge: true };
      } else if (previous) {
        const plan = planUpdate(previous, signature);
        if (plan.notMerge || plan.replaceMerge) opts = { ...setOptionOpts, ...plan };
      }
    }
    // A throwing setOption may have changed part of the model: only a call
    // that returns establishes the next baseline.
    state.signature = null;
    instance.setOption(option, opts);
    state.signature = signature;
  } catch (error) {
    report(error, "ECharts setOption failed:");
  } finally {
    state.applied = { option, optsKey: declared.optsKey };
  }
}

/**
 * Switch the theme of a live instance. ECharts' `setTheme()` rebuilds the chart
 * from its option backup, which is the *first* option ever set unless every
 * later call used `notMerge` — after a few merges it would snap back to stale
 * data. So the backup is first reset to the current declarative option;
 * `lazyUpdate` leaves that call's render to `setTheme()`, and the switch costs
 * a single update. Like any `notMerge`, it drops imperative and interaction
 * state.
 */
function switchTheme(state: ChartState, instance: ECharts, declared: Declared, report: Report) {
  const { option, setOptionOpts, theme } = declared;
  try {
    const { replaceMerge: _replaceMerge, ...opts } = setOptionOpts ?? {};
    state.signature = null;
    instance.setOption(option, { ...opts, notMerge: true, lazyUpdate: true });

    const resolved = resolveTheme(theme);
    // ECharts ignores a name it holds no theme for and keeps the current one,
    // whereas `init` falls back to the default theme. Reset first so a name the
    // library can't vouch for ends up the same either way.
    if (typeof resolved === "string" && !isThemeRegistered(resolved)) instance.setTheme({});
    instance.setTheme(resolved ?? {});
    state.signature = isObject(option) ? buildSignature(option) : null;
  } catch (error) {
    report(error, "ECharts theme switch failed:");
  } finally {
    state.themeKey = declared.themeKey;
    state.applied = { option, optsKey: declared.optsKey };
  }
}

/** showLoading / hideLoading; shallowEqual dedups inline loadingOption objects. */
function syncLoading(
  state: ChartState,
  instance: ECharts,
  showLoading: boolean,
  loadingOption: LoadingOption | undefined,
  report: Report,
) {
  const last = state.loading;
  if (last && last.showLoading === showLoading && shallowEqual(last.loadingOption, loadingOption))
    return;

  // showLoading can throw via user-registered custom loading types.
  try {
    if (showLoading) {
      instance.showLoading(loadingOption);
    } else if (last) {
      // Nothing recorded means nothing shown: a new chart needs no hideLoading.
      instance.hideLoading();
    }
  } catch (error) {
    report(error, "ECharts loading toggle failed:");
  } finally {
    state.loading = { showLoading, loadingOption };
  }
}

function syncGroup(
  state: ChartState,
  instance: ECharts,
  group: string | undefined,
  report: Report,
  message: string,
) {
  const current = state.group;
  if (current === group) return;

  try {
    updateGroup(instance, current, group);
  } catch (error) {
    report(error, message);
  } finally {
    state.group = group;
  }
}

/**
 * Bind `onEvents` through per-event proxies (see ./event-utils). The proxies
 * read the handler at call time, so only a structural change — event names, a
 * `query` (shallow), or a `context` — unbinds the old ones and binds new ones.
 */
function syncEvents(
  state: ChartState,
  instance: ECharts,
  onEvents: EChartsEvents | undefined,
  latest: { readonly current: ImperativeLatest },
  report: Report,
) {
  if (bindingsMatch(state.bound, onEvents)) return;

  // off() is bare here (no try/catch): zrender Eventful.off is a filter loop
  // that cannot throw on a real instance, and we don't track failed unbinds
  // for retry. If ECharts ever broke that invariant, the throw surfaces
  // instead of silently leaking an old listener.
  unbindEvents(instance, state.bound);
  // Recorded before binding: bindEvents fills it as it goes, so whatever was
  // attempted can still be unbound if `on()` throws.
  const bound: BoundEvents = new Map();
  state.bound = bound;
  try {
    bindEvents(instance, onEvents, latest, bound);
  } catch (error) {
    report(error, "ECharts event bind failed:");
  }
}

// --- Hook ---

/**
 * Core chart hook: manages instance lifecycle, option sync, and event binding.
 *
 * Owns all internal refs and shared mutable state — callers pass raw values only.
 * `epoch` is a structural counter: a new value recreates the instance. It is
 * the pixel-ratio counter, `undefined` unless the chart follows the ratio.
 * `attached` reports the node the container ref points at right now.
 * 核心图表 hook：管理实例生命周期、option 同步和事件绑定。
 * 内部管理所有 ref 和共享可变状态——调用方仅传入原始值。`epoch` 变化会重建实例。
 */
export function useChartCore(
  element: HTMLDivElement | null,
  shouldInit: boolean,
  config: ChartCoreConfig,
  epoch: number | undefined,
  attached: { readonly current: HTMLElement | null },
): ChartCoreReturn {
  // Opted out explicitly: the effects below leave out deps on purpose, and the
  // native compiler, unlike the Babel one, does not skip a function because of
  // its `exhaustive-deps` suppressions.
  "use no memo";
  const {
    option,
    theme,
    renderer = "canvas",
    initOpts,
    setOptionOpts,
    showLoading = false,
    loadingOption,
    onEvents,
    group,
    onError,
  } = config;

  const latestRef = useRef<ImperativeLatest>(null!);
  if (latestRef.current === null) {
    latestRef.current = { setOptionOpts, onError, onEvents };
  }

  // Declared before the lifecycle effect so the first init / bind already
  // reads this commit's values. Mutated in place: never read during render.
  useLayoutEffect(() => {
    latestRef.current.setOptionOpts = setOptionOpts;
    latestRef.current.onError = onError;
    latestRef.current.onEvents = onEvents;
  });

  const stateRef = useRef<ChartState>(null!);
  if (stateRef.current === null) {
    stateRef.current = {
      owned: undefined,
      last: undefined,
      applied: null,
      signature: undefined,
      themeKey: null,
      loading: null,
      group: undefined,
      bound: undefined,
    };
  }

  // Reactive instance for consumers' `useEffect([instance])`.
  const [liveInstance, setLiveInstance] = useState<ECharts | undefined>(undefined);

  // Memoized by hand: this hook opts out of React Compiler ("use no memo"), so
  // object theme / initOpts would otherwise be re-stringified every render.
  const themeKey = useMemo(() => computeStableKey(theme), [theme]);
  const initOptsKey = useMemo(() => computeStableKey(initOpts), [initOpts]);
  // By value, not shallow: `replaceMerge` / `transition` nest, so an inline
  // wrapper would never compare equal and setOption would re-run every render.
  const setOptionOptsKey = useMemo(() => computeStableKey(setOptionOpts), [setOptionOpts]);

  const declared: Declared = { option, setOptionOpts, optsKey: setOptionOptsKey, theme, themeKey };
  // Effect-time failures: a throw would disrupt React's commit.
  const report: Report = (error, message) =>
    reportEffectError(error, latestRef.current.onError, message);

  // =====================================================================
  // INSTANCE LIFECYCLE (acquire / recreate / release)
  //
  // A renderer / initOpts / epoch change disposes the instance and creates a
  // new one; a theme change does not (see THEME SYNC). Everything the chart
  // shows is then brought up to date through the same dedup'd sync steps the
  // per-prop effects use: on a new instance nothing is recorded, so all of it
  // is applied; on an instance this hook gets back after React hid and
  // re-showed the subtree, only what changed in the meantime.
  //
  // Cleanup only releases the reference. Disposal is decided afterwards — by
  // this effect's next run, or by the SETTLE effect — which is what lets a
  // hidden `<Activity>` keep its instance (see utils/instance-cache).
  // =====================================================================
  useLayoutEffect(() => {
    if (!shouldInit || !element) return;

    const state = stateRef.current;
    warnZeroSizeContainer(element);
    warnUnknownTheme(theme);

    // Structural identity: an idle instance cached for another key is stale.
    const cacheKey = `${renderer}\n${initOptsKey}\n${epoch}`;
    const acquired = acquireCachedInstance(element, cacheKey);
    let instance: ECharts;
    if (acquired) {
      instance = acquired.instance;
      if (
        process.env.NODE_ENV !== "production" &&
        process.env.NODE_ENV !== "test" &&
        !acquired.revived
      ) {
        console.warn(
          "react-use-echarts: multiple hooks share the same DOM element. " +
            "The shared instance is reused; renderer/initOpts changes from later hooks are ignored, " +
            "and option/theme/events/loading/group writes from later hooks overwrite earlier ones.",
        );
      }
    } else {
      try {
        // ECharts owns the container: drop a server-rendered placeholder. The
        // canvas painter clears the container itself, the SVG painter appends.
        // oxlint-disable-next-line react/immutability -- `element` is the live container node, not React data: clearing it is this effect's DOM write
        if (element.firstChild) element.textContent = "";
        instance = echarts.init(element, resolveTheme(theme), {
          renderer,
          ...initOpts,
          // A chart that follows the pixel ratio is told the current one:
          // zrender's own default dates from when its module loaded. Last, so
          // an `initOpts.devicePixelRatio` of `undefined` or `null` — with
          // which the chart still follows — cannot take its place.
          ...(epoch === undefined ? null : { devicePixelRatio: currentPixelRatio() }),
        });
      } catch (error) {
        warnMissingRegistration(error);
        report(error, "ECharts init failed:");
        return;
      }
      instance = setCachedInstance(element, instance, cacheKey);
    }

    // Anything but our own instance coming back starts from a clean record.
    const ours = acquired?.revived === true && state.last === instance;
    if (!ours) {
      state.applied = null;
      state.signature = undefined;
      state.themeKey = themeKey;
      state.loading = null;
      state.group = undefined;
    }
    state.owned = state.last = instance;

    const cleanup = () => {
      state.owned = undefined;
      setLiveInstance(undefined);

      // The release must run or the instance leaks. off() doesn't throw on real
      // ECharts; the guard keeps a misbehaving one from skipping the release or
      // disrupting React's commit.
      try {
        unbindEvents(instance, state.bound);
      } catch (error) {
        report(error, "ECharts event unbind failed:");
      } finally {
        state.bound = undefined;
        releaseCachedInstance(element);
      }
    };

    // Each stage reports its own failure, but an onError that rethrows still
    // exits the effect, and React keeps no cleanup for an effect that threw:
    // release and dispose here before passing the error on, or the instance leaks.
    try {
      if (state.themeKey !== themeKey) switchTheme(state, instance, declared, report);
      if (!optionIsCurrent(state, declared)) applyOption(state, instance, declared, report);
      syncLoading(state, instance, showLoading, loadingOption, report);
      // Nothing is bound at this point (a first run, or the cleanup unbound
      // it), so this binds the whole set.
      syncEvents(state, instance, onEvents, latestRef, report);
      syncGroup(state, instance, group, report, "ECharts group assignment failed:");
    } catch (error) {
      cleanup();
      try {
        settleCachedInstance(element, true);
      } catch (disposeError) {
        // Surface the original error; the dispose failure is secondary.
        console.error("ECharts release failed:", disposeError);
      }
      throw error;
    }

    // oxlint-disable-next-line react/set-state-in-effect -- publishes the instance this effect just acquired from ECharts (the external system)
    setLiveInstance(instance);
    return cleanup;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- non-structural config is captured at init; the sync effects below apply its changes
  }, [shouldInit, element, renderer, initOptsKey, epoch]);

  // =====================================================================
  // SETTLE
  //
  // Passive cleanup runs after the commit's DOM mutations, so by now a real
  // unmount has detached the container, while one React merely hid is still
  // in the document. The cache disposes an idle instance in the first case and
  // keeps it in the second; it does nothing while a hook still holds it.
  // `attached` is the node the caller's ref currently points at.
  // =====================================================================
  // Declared before the settle effect: React runs a component's cleanups in
  // declaration order, so the flag is already set when that one runs because
  // the hook is going away (unmount, or passive effects being disconnected).
  const leavingRef = useRef(false);
  useEffect(() => {
    leavingRef.current = false;
    return () => {
      leavingRef.current = true;
    };
  }, []);

  useEffect(() => {
    if (!element) return;
    return () => {
      // The hook stays, and React attached this very node again before
      // running this cleanup: a Suspense boundary that had hidden the chart is
      // showing it again (its passive effects stayed connected, and the
      // `element` update made while hidden only rendered now). The lifecycle
      // effect takes the instance back on the next render.
      // eslint-disable-next-line react-hooks/exhaustive-deps -- the value at cleanup time is the point
      if (!leavingRef.current && attached.current === element) return;
      try {
        settleCachedInstance(element);
      } catch (error) {
        report(error, "ECharts release failed:");
      }
    };
  }, [element, attached]);

  // =====================================================================
  // THEME SYNC
  //
  // A layout effect, so the chart changes in the same frame as the page's own
  // light/dark styling. The instance is kept: `instance` stays the same object,
  // and events, loading and group membership need no re-application.
  // =====================================================================
  useLayoutEffect(() => {
    const state = stateRef.current;
    const instance = state.owned;
    if (!instance || state.themeKey === themeKey) return;

    warnUnknownTheme(theme);
    switchTheme(state, instance, declared, report);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- themeKey stands in for theme (compared by value); the option is read as of the switch
  }, [element, themeKey]);

  // =====================================================================
  // OPTION SYNC
  //
  // Re-applies only on a real prop change: a new `option` reference (always —
  // shallow comparison can't see nested data the caller mutated before cloning
  // the wrapper) or a changed `setOptionOpts` value. An unrelated render thus
  // never overwrites an imperative setOption / clear / appendData; the next
  // real prop change wins. `state.applied` skips the run right after init.
  // =====================================================================
  useEffect(() => {
    const state = stateRef.current;
    const instance = state.owned;
    if (!instance || optionIsCurrent(state, declared)) return;

    applyOption(state, instance, declared, report);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- setOptionOptsKey stands in for setOptionOpts (compared by value)
  }, [element, option, setOptionOptsKey]);

  // =====================================================================
  // EVENT REBINDING
  //
  // Handlers are reached through per-event proxies that read the latest
  // `onEvents` at call time, so a changed handler reference needs no work:
  // `syncEvents` rebinds only on a structural change (the lifecycle binds the
  // initial set).
  // =====================================================================
  useEffect(() => {
    const state = stateRef.current;
    const instance = state.owned;
    if (!instance) return;

    syncEvents(state, instance, onEvents, latestRef, report);
  }, [element, onEvents]);

  // =====================================================================
  // LOADING TOGGLE — dynamic changes (the lifecycle applies the initial state).
  // =====================================================================
  useEffect(() => {
    const state = stateRef.current;
    const instance = state.owned;
    if (!instance) return;

    syncLoading(state, instance, showLoading, loadingOption, report);
  }, [element, showLoading, loadingOption]);

  // =====================================================================
  // GROUP SWITCH — dynamic group changes (the lifecycle assigns the initial group).
  // =====================================================================
  useEffect(() => {
    const state = stateRef.current;
    const instance = state.owned;
    if (!instance) return;

    syncGroup(state, instance, group, report, "ECharts group switch failed:");
  }, [element, group]);

  // =====================================================================
  // IMPERATIVE API
  //
  // Only the calls the hook has to see: the ones that change what is on the
  // chart (so the next declarative update must not assume the last one is
  // still there), plus dispatchAction / resize. Everything else is on
  // `instance`.
  //
  // No instance → no-op. When the instance throws: with onError, route the
  // error; without onError, rethrow.
  //
  // useMemo keeps method identities stable, so consumer effects with
  // `[chart.setOption]` deps don't thrash (React Compiler doesn't memoize this
  // hook). Every method reads refs at call time, so there are no deps.
  // =====================================================================
  const api = useMemo(() => {
    const withInstance = (fn: (instance: ECharts, state: ChartState) => void): void => {
      const state = stateRef.current;
      const instance = state.owned;
      if (!instance) return;
      try {
        fn(instance, state);
      } catch (error) {
        routeImperativeError(error, latestRef.current.onError);
      }
    };

    return {
      setOption: (newOption: EChartsCoreOption, opts?: SetOptionOpts) =>
        withInstance((instance, state) => {
          // Whatever happens next, the chart no longer shows the declared option.
          state.signature = null;
          instance.setOption(newOption, { ...latestRef.current.setOptionOpts, ...opts });
        }),

      dispatchAction: (payload, opt) =>
        withInstance((instance) => instance.dispatchAction(payload, opt)),

      clear: () =>
        withInstance((instance, state) => {
          state.signature = null;
          instance.clear();
          // Blank now: a plain merge of the next option is exact again.
          state.signature = undefined;
        }),

      resize: (opts) => withInstance((instance) => instance.resize(opts)),

      appendData: (params) =>
        withInstance((instance, state) => {
          state.signature = null;
          instance.appendData(params);
        }),
    } satisfies Omit<ChartCoreReturn, "instance">;
  }, []);

  // Re-created only on init or dispose, so consumers spreading the result keep
  // stable method identities across unrelated renders.
  return useMemo<ChartCoreReturn>(() => ({ instance: liveInstance, ...api }), [liveInstance, api]);
}
