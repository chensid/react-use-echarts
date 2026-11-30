/**
 * The point of this project: everything here runs on the minimum React the
 * library declares. A directory inside the repository falls back to the
 * repository's own `node_modules` for whatever it lacks, so say so loudly.
 */
import { expect, it } from "vite-plus/test";
import { version as reactVersion } from "react";
import { version as reactDomVersion } from "react-dom";

it("runs on React 19.2.0 and React DOM 19.2.0", () => {
  expect(reactVersion).toBe("19.2.0");
  expect(reactDomVersion).toBe("19.2.0");
});
