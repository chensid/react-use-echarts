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

The project uses stable TypeScript 7 for command-line checking (`vp exec tsc -b`). `vp check` and the declarations `vp pack` emits use tsrs, the Rust port of TypeScript 7 bundled with Vite+. Packing notes that generating declarations with tsrs is experimental, so diff `dist/**/*.d.ts` against the previous build when a Vite+ upgrade changes tsrs. Keep `tsconfig: "tsconfig.lib.json"` paired with `dts: { generator: "tsrs" }` in each declaration-emitting pack entry, and validate declaration changes with `vp pack` as well as type checking.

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

The React Compiler runs through `@vitejs/plugin-react`'s native Oxc compiler (`oxc-transform-react`): `react({ compiler: true })` in the top-level `plugins`, and `packReactCompiler()` in the index, development/index and portal `pack[]` entries (`server` is left uncompiled so `EChartStatic` stays a plain function a Server Component can call). It replaced the Babel setup on 2026-12-24, after [Oxc's guide](https://oxc.rs/docs/guide/usage/transformer/react-compiler.html) called the compiler ready for production use. The plugin-react 6.4.0 and `oxc-transform-react` 0.164.0 READMEs still carried the experimental label on that date.

- **Opt-outs:** hooks whose memo cache saves nothing, or whose effects leave out deps on purpose, start with `"use no memo"`. The native compiler does not skip a function because of its `react-hooks/exhaustive-deps` suppressions, as the Babel plugin does.
- **Result of the switch:** with those opt-outs, `dist/` differs from the Babel build only in the directives and one local variable name, and the `.d.ts` files are byte-identical.
- **Upgrades:** plugin-react caps its `oxc-transform-react` peer range (6.4.0: `>=0.152.0 <0.165.0`; vitejs/vite-plugin-react#1437), so a newer Oxc release can need a plugin-react release first. On each bump, compare `dist/` with the previous build, `.d.ts` files included, and run `vp test`, `vp run test:react-19.2` and `vp run size`. Set `compiler: { logDiagnostics: true }` temporarily to see which functions the compiler skips.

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
