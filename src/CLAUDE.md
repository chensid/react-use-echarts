# src/ — Working Notes

> Loaded when working under `src/`. Toolchain, conventions, anti-patterns, and troubleshooting live in the root `CLAUDE.md`.

The design and the reasons for it are in the source comments. Read the ones for the part you change: `hooks/internal/use-chart-core.ts` (what the hook records about its chart, every effect, the imperative API), `utils/instance-cache.ts` (release, settle, park), `utils/update-plan.ts` (how a new `option` becomes `setOption` flags), `hooks/internal/event-utils.ts` (event proxies). This file holds only the rules that span files and the checks the code cannot show.

## Rules

- **Sync steps** — an effect in `useChartCore` that applies a prop calls the same module-level step as the lifecycle effect (`applyOption`, `switchTheme`, `syncLoading`, `syncEvents`, `syncGroup`). Each step dedups against `ChartState` and records its attempt even when it fails, so a call known to fail is not repeated.
- **Values read at call time** come from a ref synced in a layout effect (`latestRef`). Don't use `useEffectEvent`: on React 19.2, the minimum peer, its callback goes stale inside `memo()` / `forwardRef` components (`utils/error.ts`).
- **Errors** — effects report through `reportEffectError`, imperative methods through `routeImperativeError`. Guard `off` and `dispose` on cleanup paths, where a throw would disrupt React's commit. `off()` in `syncEvents` is bare on purpose; its comment says why.
- **Memoization** — `useChartCore`, `useLazyInitForElement`, `useResizeObserver` and `<EChart>` opt out of React Compiler with `"use no memo"`, so whatever needs a stable identity there is memoized by hand. An `exhaustive-deps` suppression alone does not opt a function out: the native compiler ignores it by default. React Compiler does compile `useEcharts`; keep that hook's final `useMemo` anyway, because consumers put the returned object in dependency arrays.

## Checks

- To see what React Compiler caches, run `vp pack`, then `grep -n 'c([0-9]' dist/index.js`. The source does not show it.
- A change to `utils/update-plan.ts` needs a case in `__tests__/browser/update-compound.test.tsx`, which compares the updated chart with a fresh one. Unit tests mock `ComponentModel.hasClass` and cannot show what ECharts does with the flags.
- The `dangerouslySetInnerHTML` object of `<EChart ssr>` must keep its identity: React 19.2 writes `innerHTML` again for every new object, which wipes the live chart. The repo's own React compares the strings and cannot show a regression, so `__tests__/components/EChart.ssr.test.tsx` checks the identity and `compat/react-19.2` hydrates the packed library on 19.2.0.
