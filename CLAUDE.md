# react-use-echarts — Development Guide

React hooks library for Apache ECharts. Hook + declarative component, TypeScript, zero runtime deps.

- **ESM-only** | interactive charts are client-side; `react-use-echarts/server` and `<EChart ssr>` render static SVG on the server

## Vite+ Toolchain

> Vite+'s own agent guide (built-in commands vs scripts, tool versions, review checklist; regenerated with each Vite+ release): `node_modules/vite-plus/AGENTS.template.md`. Full docs: `node_modules/vite-plus/docs`

Project-specific commands:

```bash
vp install                    # Install dependencies
vp dev                        # Dev server (localhost:3000, serves examples/)
vp build                      # Build examples app → site-dist/
vp pack                       # Library build → dist/
vp exec playwright install chromium # Install Chromium once (`--with-deps` on Linux/CI)
vp test                       # Single run of all three configured projects
vp test --project unit        # Unit/happy-dom project only
vp test --project browser     # Real-Chromium browser project only
vp test --project examples    # Examples app smoke (vp dev on :3190 + Chromium)
vp test --project unit src/__tests__/utils/update-plan.test.ts # One test file
vp test watch                 # Watch mode
vp run test:react-19.2        # Packed library in the react 19.2.0 consumer (compat/react-19.2)
vp test --coverage --project unit # Coverage report (v8), matching CI
vp lint                       # Oxlint
vp check                      # format + lint + typecheck (typecheck via tsrs)
```

**Pre-PR checklist:** install Chromium once, then run `vp check --deny-warnings && vp test` (all projects). CI fails on lint warnings, so plain `vp check` passing locally is not enough. When the change touches rendering, hydration, keep-alive or public types, also run `vp run test:react-19.2` (CI does, on Node 26).

### Dependency pins

Vite+ manages Vite, Rolldown, Vitest, Oxfmt, Oxlint, tsrs, and tsdown as one toolchain. Read the current Vite+ pins from `pnpm-workspace.yaml` and run `vp toolchain` for bundled tool versions. Consequences for dependency management:

- Dependency versions live in the root `pnpm-workspace.yaml` `catalog`. `package.json` uses `catalog:` for `vite`, `vite-plus`, `vitest`, `@vitest/browser-playwright`, and `@vitest/coverage-v8`.
- Keep `pnpm-workspace.yaml` overrides for both `vite` → `@voidzero-dev/vite-plus-core` and `vitest` → the exact bundled Vitest version. This keeps Vite+ internals, browser providers, coverage, and `vp test` on one runner copy. The override keys carry an explicit `@*` range (`vite@*` / `vitest@*`): a bare key matches every spec including `catalog:`, so `vp up` would rewrite the catalog reference to a concrete version. Do not drop the `@*`.
- Toolchain upgrades (Vite+ / pnpm pin): follow `CONTRIBUTING.md` → Toolchain Updates. Keep Vitest and its browser/coverage packages at the Vite+-bundled version, even when npm offers a newer major.
- Tests import from `vite-plus/test`, not from `vitest`. The `vitest` package is present only as an exact Vite+ catalog/override pin so Vite+ internals and opt-in providers share the bundled runner copy. Don't add the obsolete `@voidzero-dev/vite-plus-test` package.
- Browser-mode providers are **opt-in peers**: `@vitest/browser-playwright` (its `playwright` peer is installed too), imported from `vite-plus/test/browser-playwright`. Keep provider and coverage package versions aligned to the catalog's bundled Vitest pin.

### Release-age gate

pnpm enforces a built-in 24h `minimumReleaseAge` gate. The `minimumReleaseAgeExclude` list in `pnpm-workspace.yaml` is generated installation policy, not permanent dependency configuration:

- In loose mode, pnpm self-populates `minimumReleaseAgeExclude` whenever an install pulls a version younger than 24h, so entries accumulate on their own. Each entry is a no-op once its version ages past 24h.
- `minimumReleaseAgeExcludePrune: true` (pnpm 11.22+) is enabled in `pnpm-workspace.yaml`, but by design it only drops entries the freshly written lockfile no longer resolves (a version or package that is gone). It never prunes by age, so an entry whose version is still locked stays after it matures.
- In every dependency-bump PR, check real publish times (`npm view <pkg> time`) and prune matured entries by hand. Retain entries while their versions are still inside the release-age window; do not assume the list should be empty after an upgrade.
- Verify with `vp install --frozen-lockfile`, which is what CI runs: it re-validates the lockfile against the gate and fails with `ERR_PNPM_MINIMUM_RELEASE_AGE_VIOLATION` on any unexcluded immature version.

### TypeScript 7

The project uses stable TypeScript 7; read its pin from `package.json`. `vp exec tsc -b` checks the solution projects with that pin, while `vp check` type-checks through the Vite+-bundled tsrs (a Rust port of TypeScript 7 whose TypeScript version can be ahead of the pin or behind it, so its diagnostics can differ; `vp --version` shows it). Each declaration-emitting `pack[]` entry explicitly pairs `tsconfig: "tsconfig.lib.json"` with `dts: { generator: "tsrs" }` (the `development/index` entry sets `dts: false`; its types come from `dist/index.d.ts`), so the same bundled tsrs emits the declarations from the library's leaf project, as in Vite+'s own library template. Keep the generator explicit: tsrs is never selected automatically, so an entry without it falls back to `tsgo`, where the pinned TypeScript emits the declarations. `vp pack` notes that tsrs is experimental, so when a Vite+ upgrade changes the bundled tsrs, diff `dist/**/*.d.ts` against the previous build. If tsrs ever emits wrong declarations, `tsgo` is the way back: drop `generator` from the entries. Validate declaration changes with `vp pack` (including publint/ATTW), not type checking alone.

## Architecture

The design is documented in the source comments. `src/CLAUDE.md`, which loads when working under `src/`, says where to look and holds the rules that span files.

- Entries: `index` (hook, `<EChart>`, `<EChartsProvider>`), `portal` (React content in tooltip / data view), `server` (static SVG; the only entry without `"use client"`), `preset-full`, `themes/registry`. `requireUseClient` in `vite.config.ts` guards the directive on every client entry.
- React Compiler uses `@vitejs/plugin-react` + `@rolldown/plugin-babel` (`reactCompilerPreset()`) in the top-level `plugins` (dev/build) and the `pack[]` entries with client React code (index, development/index and portal). `server` is left uncompiled on purpose: `EChartStatic` must stay a plain function a Server Component can call, and compiled output opens with a memo-cache hook. Stay on Babel: the native Oxc compiler (`react({ compiler: true })`) works here but waits on upstream blockers. The adoption criteria, the `.d.ts` exclude each `pack[]` entry would need, and the last measurement live in `CONTRIBUTING.md` → React Compiler.

## Testing

- Three Vitest projects (`test.projects` in `vite.config.ts`, whose comments describe each project's scope): **`unit`** — happy-dom, with `echarts/core` mocked wherever a test would otherwise create a real chart; **`browser`** — real chromium via `@vitest/browser-playwright` (`src/__tests__/browser/**`) for what happy-dom can't simulate. Smoke level: assert effects are observable, not exact frame counts; **`examples`** — `examples/__tests__/`: globalSetup serves the examples app with `vp dev` and every route opens in a fresh Chromium page, failing on `console.error`/uncaught errors. It stays on the dev server because ECharts' "used but not imported" checks are dev-only, and on fresh pages because `echarts.use()` registrations are page-global.
- **`compat/react-19.2`** is not a `test.projects` entry: it is a consumer project with its own `package.json`, lockfile and `node_modules`, pinned to the minimum peer (`react` / `react-dom` 19.2.0), that loads the packed library. `vp run test:react-19.2` packs, installs it frozen, runs its Chromium tests and two `tsc --noEmit` programs. The repo's React is newer and hides 19.2-only behavior (`dangerouslySetInnerHTML` identity, how `<Activity>` hides a portal). Its pins are the point: never bump them with the repo's dependencies; `versions.test.tsx` fails if another React is loaded. Root lint/typecheck ignore `compat/` (its dependencies exist only after its own install); formatting still covers it
- Coverage thresholds are enforced (v8: 95% statements/functions/lines, 90% branches); `vp test --coverage --project unit` exits non-zero when unmet, matching CI. Source sits at 100% today, so the gap is deliberate headroom for churn — not a licence to land uncovered code
- Shared mocks and unit-test gotchas live in `src/__tests__/CLAUDE.md`, which loads when working under `src/__tests__/`

## Conventions

- **Commit format:** `<type>: <subject>` or `<type>(<scope>): <subject>`, with type one of `feat|fix|docs|test|refactor|perf|chore|ci` (e.g. `chore(deps-dev): bump playwright to 1.65.0`)
- **Types-first:** define types in `src/types/index.ts` before implementing
- **Resource cleanup:** effects that create subscriptions, listeners, observers, timers/RAFs, or other persistent resources must return paired cleanup; state/config synchronization effects need no cleanup when they acquire no resource
- **Lint splits components from everything else** — `react/only-export-components` is an error, so a file exports either components or hooks/contexts/utilities: contexts live in `src/context.ts`, components in `src/components/`, and an entry that mixes them (`src/server.ts`) only re-exports
- **Third-party code** — `src/utils/update-plan.ts` is adapted from vue-echarts (MIT). Keep its `/*! … */` notice (it survives into `dist/`) and `THIRD-PARTY-NOTICES.md`, which ships in the package
- **ECharts registration is the consumer's responsibility** — this library does not auto-register charts/components/renderers/features. Apps call `registerEchartsFull()` (from `react-use-echarts/preset-full`) for the everything-included path, or `echarts.use([...])` selectively. Mirrors `vue-echarts` / `nuxt-echarts` / `react-chartjs-2`. See `src/preset-full.ts` for the why. For the same reason, don't add `import "echarts"` to `src/index.ts`: the root entry must stay modular and must not force the full ECharts registry into every consumer bundle.

## Anti-patterns

- Don't recreate the instance for a theme change — themes switch on the live instance (`switchTheme` in `use-chart-core.ts`); only `renderer`, `initOpts` and the device-pixel-ratio epoch are structural
- Don't add instance pass-through methods to the hook's return value: it carries only the calls the hook has to see (`setOption`, `clear`, `appendData` invalidate the update baseline; `resize` / `dispatchAction` route errors). Reads and exports belong on `instance`
- Don't mutate `theme`, `initOpts` or `setOptionOpts` objects in place; distinct objects dedup only when their `JSON.stringify` output matches (property order affects the key), while memoization avoids repeated serialization
- Don't duplicate API reference from `README.md` into this file
- Don't add a `react-use-echarts/core` subpath: the root entry is already the modular one
- Don't ship a raw `process` reference: `dist/index.js` and the subpaths are built with NODE_ENV defined as `"production"`, `dist/development/index.js` (the `development` export condition) with a `typeof process`-guarded expression, and `forbidRawProcess` in `vite.config.ts` fails `vp pack` otherwise

## Troubleshooting

| Problem                                                                                                                       | Cause                                                                     | Fix                                                                                                                                                                                                                     |
| ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit test fails: `Renderer 'undefined' is not imported`                                                                       | Missing `vi.mock("echarts/core")`                                         | Add the mock (hoisted above imports); browser tests use real ECharts modules                                                                                                                                            |
| Test lint errors                                                                                                              | `tsconfig.test.json` not correct                                          | Check `include` patterns                                                                                                                                                                                                |
| `vite.config.ts`: TS2321 `Excessive stack depth` comparing `Plugin`                                                           | Plugin typed on the standalone `rolldown` peer, not Vite+'s bundled copy  | Wrap it like `reactCompiler()` in `vite.config.ts`: assert to Vite+'s `Plugin`                                                                                                                                          |
| StrictMode double-mount issues                                                                                                | Instance cache refCount mismatch                                          | Check `src/utils/instance-cache.ts` logic                                                                                                                                                                               |
| Chart disposed (or leaked) around `<Activity>` / `<Suspense>`                                                                 | Release / settle split in the instance cache                              | `releaseCachedInstance` runs in layout cleanup, `settleCachedInstance` in passive cleanup (skipped when a re-suspended boundary re-attached the node); see the file header, `browser/keep-alive` and `browser/suspense` |
| `vp pack`: `… lost its "use client" directive`                                                                                | A client entry file lost the directive                                    | Restore `"use client"` at the top of the entry; only `src/server.ts` goes without it                                                                                                                                    |
| `Renderer 'undefined' is not imported` (dev) or `TypeError: … is not a constructor` (production) at first `useEcharts()` init | App forgot to register charts/renderers                                   | Call `registerEchartsFull()` at app entry, or `echarts.use([...])` selectively before render                                                                                                                            |
| `vp test`: `Could not find 'vitest' bin entry`                                                                                | Stale `vitest`/`vite-plus-test` alias or mismatched catalog/override pins | Rerun `vp migrate --no-interactive`, keep tests on `vite-plus/test`, and verify `vp --version` bundled Vitest matches the catalog pin                                                                                   |
