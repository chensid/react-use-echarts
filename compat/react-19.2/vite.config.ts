import { defineConfig } from "vite-plus";
import { playwright } from "vite-plus/test/browser-playwright";

// Run from the repository root with `vp run test:react-19.2`. The tools (Vite+,
// Playwright, TypeScript) are the repository's; React, React DOM, ECharts and
// the packed library are this project's own.
export default defineConfig({
  // The library is a `file:` dependency: its content changes with every
  // `vp pack` while the lockfile, which keys Vite's pre-bundle cache, does not.
  // Without this a local run would keep testing the previous build.
  optimizeDeps: { force: true },
  test: {
    name: "react-19.2",
    include: ["tests/**/*.test.tsx"],
    // Renders the server markup in Node, where `<EChart ssr>` takes its server path.
    globalSetup: ["./global-setup.tsx"],
    browser: {
      enabled: true,
      provider: playwright(),
      instances: [{ browser: "chromium" }],
      headless: true,
    },
  },
});
