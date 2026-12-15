# Contributing to react-use-echarts

Thanks for your interest in improving `react-use-echarts`!

## Prerequisites

- Node.js 24.11+ on 24.x, or 26+ (CI covers the 24.x minimum and latest 26.x). The range lives in `package.json` → `devEngines.runtime`, which Vite+ uses to select Node.js and pnpm checks on install. It is deliberately not `engines`, which package managers would apply to consumers' installs of this browser-only package.
- Vite+ CLI (`vp`) available in your shell
- Git 2.32+ (required by `vp staged`)

## Quick Start

1. Fork this repository and clone it locally.
2. Install dependencies: `vp install`.
3. Install the Playwright Chromium binary: `vp exec playwright install chromium` (use `--with-deps` on Linux).
4. Create a feature branch: `git checkout -b feat/my-feature`.
5. Start the playground for manual verification: `vp dev` (serves the examples on <http://localhost:3000>).
6. Implement and self-test your changes.

## Development Commands

- `vp dev` – run the Vite dev server with the examples under `examples/`.
- `vp check` – run format + lint + typecheck (via tsrs) in one command; `vp lint` runs Oxlint alone.
- `vp test` – run all three Vitest projects once. Add `--project unit` (happy-dom), `--project browser` (real Chromium) or `--project examples` (smoke-tests every route of the examples app, served by `vp dev` on port 3190) to run just one.
- `vp test watch` – run the suite in watch mode.
- `vp run test:react-19.2` – pack the library and test it in `compat/react-19.2`, a consumer project pinned to the minimum supported React (see [Minimum React](#minimum-react)).
- `vp test --coverage --project unit` – generate the v8 coverage reports, matching CI.
- `vp build` – build the examples application into `site-dist/`.
- `vp pack` – build the library (ESM) and type declarations into `dist/`. Runs `publint` + `attw` automatically.

After installing Chromium, run `vp check --deny-warnings && vp test` before opening a pull request; this covers the unit, browser and examples projects. `--deny-warnings` matches CI, which fails on lint warnings as well as errors. CI additionally packs the library, enforces coverage and bundle budgets, repeats the unit project across its Node matrix, and runs the browser and examples projects and the minimum-React consumer on Node 26.

## Editor and TypeScript 7

For VS Code, install the workspace recommendations: [TypeScript 7](https://marketplace.visualstudio.com/items?itemName=TypeScriptTeam.native-preview) for the native language service (not the older JavaScript and TypeScript Nightly extension), and [Vite Plus Extension Pack](https://marketplace.visualstudio.com/items?itemName=VoidZero.vite-plus-extension-pack) for Oxc and Vitest integration. Open a `.ts` or `.tsx` file and run **TypeScript: Enable TypeScript 7**, then select the workspace TypeScript version; the workspace's `js/ts.tsdk.path` alone does not enable the native language service.

The project uses stable TypeScript 7 for command-line checking (`vp exec tsc -b`) and declaration generation (`vp pack`). Packing warns about the declaration generator, and neither warning means the compiler is a prerelease. On TypeScript 7.0 it says that the `tsgo` generator is deprecated: the bundled declaration plugin will remove its 7.0 backend, so upgrade `typescript` to 7.1 once it is stable, before or together with the Vite+ upgrade that removes it. On 7.1 and later it says that TypeScript Go is experimental, which concerns its programmatic API. Keep `tsconfig: "tsconfig.lib.json"` paired with `dts: { generator: "tsgo" }` in each declaration-emitting pack entry, and validate declaration changes with `vp pack` as well as type checking.

## Toolchain Updates

Vite+ owns the local Vite/Vitest/Oxlint/Oxfmt/Rolldown toolchain. To align this repo with a new Vite+ release, upgrade the global CLI first (`vp upgrade`), then run `vp migrate --no-interactive` from the repository root and review the diff. The migration updates the pnpm catalog, Vite/Vitest overrides, lockfile, and supported build configuration. Use `--full` only when also refreshing the Vite+ hook/editor/agent setup. Keep Vitest and its browser/coverage packages aligned with the version bundled by Vite+.

Vite+ also manages the pnpm version pinned in `package.json`. Use `vp env pin pnpm@<version> --target package-manager --force` to upgrade it, then run `vp install` and verify `vp install --frozen-lockfile` before committing the updated manifest and lockfile. `compat/react-19.2` carries the same `packageManager` pin and records it in its own lockfile: update the field there too, run `vp install` in that directory, and commit its lockfile with the rest (`vp run test:react-19.2` installs it frozen).

## Minimum React

The repository develops against the newest React, which hides what only the minimum peer does: React DOM 19.2 writes `innerHTML` again for every new `dangerouslySetInnerHTML` object (19.3 compares the strings), and `<Activity>` hides a portal's host but not the portal's own nodes. `compat/react-19.2` is a consumer project that keeps those covered:

- It has its own `package.json`, `pnpm-workspace.yaml` (which makes it a separate pnpm project, outside the root catalog and overrides) and lockfile. `react` and `react-dom` are pinned to `19.2.0`, `@types/react*` to 19.2.x, and `react-use-echarts` is `file:../..` — pnpm copies the packed files (`dist`, per the `files` field), so the library resolves `react` from the consumer, as in a real install. The tools (Vite+, Playwright, TypeScript) are the repository's.
- `vp run test:react-19.2` runs `vp pack`, a frozen install in the consumer, its Chromium tests (hydration and re-render of `<EChart ssr>` over markup rendered in Node, lazy init, `<Activity>` / `<Suspense>` keep-alive) and two `tsc --noEmit` programs (the tests; `types/`, which augments `Register` for the main and the server entry).
- **The pins are the point.** Do not bump them with the repository's dependencies (Dependabot only watches `/`). Change them only when the peer range in the root `package.json` changes — then rename the directory and the script to match, run `vp install` inside it and commit its lockfile. `tests/versions.test.tsx` fails when anything but 19.2.0 is loaded.
- The root `vp check` formats `compat/` but does not lint or type-check it: its dependencies exist only after its own install.
- A fix for behavior that only shows on the minimum React needs a case here. Confirm it fails without the fix — the repository's own tests cannot.

## React Compiler

The React Compiler runs through Babel (`@rolldown/plugin-babel` with `reactCompilerPreset()`) in the top-level `plugins` and in the index, development/index and portal `pack[]` entries (`server` is left uncompiled so `EChartStatic` stays a plain function a Server Component can call). The native Oxc compiler (`react({ compiler: true })`, backed by `oxc-transform-react`) works here but is deliberately deferred, for upstream reasons rather than technical ones. Last measured on 2026-11-11 with Vite+ 1.5.1 (tsdown 0.23.4), `@vitejs/plugin-react` 6.3.0 and `oxc-transform-react` 0.156.0 / 0.158.0:

- **Integration:** top-level `react({ compiler: true })` covers dev/build/tests. Each `pack[]` entry with React code needs its own `react({ compiler: true, exclude: [/\/node_modules\//, /\.d\.[cm]?ts$/] })`. Without the `.d.ts` exclude the pack still succeeds and publint/attw still pass, but `dist/index.d.ts` is emitted as an empty `export {}`, so diff the declarations whenever this changes. Rolldown/tsdown have no built-in `reactCompiler` option.
- **Result:** 0.156.0 and 0.158.0 emit byte-identical `dist`. The native compiler caches `useLazyInit`, `useResizeObserver`, `useEcharts` and `EChart` (Babel: `useLazyInit` and `EChart`), passes all tests, and leaves `.d.ts` unchanged; `dist/index.js` gzips to 5.65 kB (Babel, built without its HMR cache reset: 5.58 kB). With `compiler: { logDiagnostics: true }` it reports only the three `react-hooks/exhaustive-deps` suppressions, in `useLazyInitForElement` and `useChartCore`, which both compilers skip. (That measurement is of v3. Since v4, `EChart` opts out with `"use no memo"`: caching its props costs about 1.1 kB gzip and saves nothing `useEcharts` does not already dedup.)
- **Revisit when all of these hold** (none did on the measurement date):
  - The peer range is settled (vitejs/vite-plugin-react#1437). It was reopened on 2026-11-02: the range is capped at `>=0.152.0 <0.157.0`, so it falls behind with each Oxc release, and pnpm reports 0.158.0 as an unmet peer.
  - plugin-react accepts an `oxc-transform-react` that has the fixes for oxc-project/oxc#26519 (outlined-closure `ReferenceError`) and #26161 (BigInt literals). Both shipped in 0.157.0, one release past the range; 0.156.0, the newest version it accepts, predates them.
  - plugin-react/Oxc drop the experimental label, which the 6.3.0 README still carries.

On adoption, re-verify memo caches, tests, and package output before removing the Babel dependencies.

## Pull Request Guidelines

- Keep each PR focused on a single feature or fix.
- Update documentation in **both** `README.md` **and** `README-zh_CN.md` (and `examples/`, API comments) when behavior or public APIs change.
- Add or update tests in `src/__tests__` for any logic changes.
- Ensure `vp check --deny-warnings` and `vp test` pass locally.
- Describe the motivation, solution, and validation steps in the PR body.
- **Add a changeset** (`vp run changeset`) for any user-visible change — pick `patch` for fixes, `minor` for additive features, `major` for breaking changes. Internal-only refactors that don't affect the published API may skip this with a note in the PR description.

## Releasing

Releases are driven by [changesets](https://github.com/changesets/changesets):

1. PRs include a `.changeset/*.md` file describing the change.
2. Pushes to `main` run `ci.yml`; a successful push-triggered run starts `release.yml`, which keeps an open release PR (titled `chore: release`, from `changeset-release/main`) or publishes a merged version bump via npm OIDC. Its `select-mode` job picks one of the two: `version` updates the release PR; `pack` builds the tarball and `publish` publishes it. Only `publish` holds `id-token: write`.
3. The release continues only when `main`'s HEAD is the commit CI tested, and every job checks out that commit. If `main` has moved on, it skips and the newer push's CI run triggers the release, so an untested commit is never versioned or published.

Hotfixes follow the same flow. `changeset version` output (CHANGELOG / version bumps) belongs only in the auto-generated release PR, never in feature PRs.

The release PR needs one manual step. Changesets opens it with `GITHUB_TOKEN`, so GitHub parks its `pull_request` run in the `action_required` state: `test (24)` / `test (26)` never report, and because both are required the merge is refused with `405 2 of 2 required status checks are expected`. Anyone with write access can approve the parked run, then merge once it passes — choose **Approve and run** on the run (PR checks tab or Actions tab), or from the CLI:

```bash
gh run list --workflow CI --branch changeset-release/main --event pull_request --limit 1
gh api -X POST repos/chensid/react-use-echarts/actions/runs/<run-id>/approve
```

Nothing else unblocks it:

- `workflow_dispatch` on `changeset-release/main` does not help: on the 3.2.3 release PR (#594) the dispatched run's passing checks never appeared in the PR's check rollup.
- Do not push a throwaway commit to the release branch to start CI.
- The approval settings under Actions cover forks only, so no repository toggle removes this step (see [Events that trigger workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#pull_request)). Creating the PR with a personal access token or GitHub App token would avoid it, at the cost of managing that credential.

## Reporting Issues

When filing an issue, please include:

- Version information: `react-use-echarts`, React, ECharts, Node.js.
- Clear steps to reproduce (ideally a minimal sandbox or code sample).
- Expected behavior and actual behavior.
- Any relevant logs, stack traces, or screenshots.

## License

By contributing, you agree that your contributions will be licensed under the MIT License.
