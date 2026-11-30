import { describe, it, expect, vi, beforeEach } from "vite-plus/test";
import * as echarts from "echarts/core";
import {
  isBuiltinTheme,
  isBuiltinThemeRegistered,
  isKnownTheme,
  isThemeRegistered,
  markBuiltinThemeRegistered,
  registerCustomTheme,
  resolveTheme,
  __resetThemeStateForTesting__,
} from "../../themes";

vi.mock("echarts/core", () => ({
  registerTheme: vi.fn(),
}));

describe("themes utilities", () => {
  beforeEach(() => {
    __resetThemeStateForTesting__();
    vi.clearAllMocks();
  });

  describe("isBuiltinTheme", () => {
    it("should return true for light theme", () => {
      expect(isBuiltinTheme("light")).toBe(true);
    });

    it("should return true for dark theme", () => {
      expect(isBuiltinTheme("dark")).toBe(true);
    });

    it("should return true for macarons theme", () => {
      expect(isBuiltinTheme("macarons")).toBe(true);
    });

    it("should return false for unknown theme", () => {
      expect(isBuiltinTheme("unknown")).toBe(false);
    });

    it("should return false for empty string", () => {
      expect(isBuiltinTheme("")).toBe(false);
    });
  });

  describe("builtin theme registration state", () => {
    it("should treat light/dark as always registered (no registry needed)", () => {
      expect(isBuiltinThemeRegistered("light")).toBe(true);
      expect(isBuiltinThemeRegistered("dark")).toBe(true);
    });

    it("should track registered builtin themes separately from builtin names", () => {
      expect(isBuiltinTheme("macarons")).toBe(true);
      expect(isBuiltinThemeRegistered("macarons")).toBe(false);

      markBuiltinThemeRegistered("macarons");

      expect(isBuiltinThemeRegistered("macarons")).toBe(true);
    });

    it("should clear registered builtin theme state", () => {
      markBuiltinThemeRegistered("macarons");
      __resetThemeStateForTesting__();

      expect(isBuiltinThemeRegistered("macarons")).toBe(false);
    });
  });

  describe("isKnownTheme", () => {
    it("should know built-ins and the names echarts/core registers itself", () => {
      for (const name of ["light", "dark", "macarons", "default"]) {
        expect(isKnownTheme(name)).toBe(true);
      }
      expect(isKnownTheme("not-registered")).toBe(false);
    });
  });

  describe("registerCustomTheme", () => {
    it("should register custom theme with echarts", () => {
      const customTheme = { color: ["#ff0000", "#00ff00", "#0000ff"] };

      registerCustomTheme("myCustomTheme", customTheme);

      expect(echarts.registerTheme).toHaveBeenCalledWith("myCustomTheme", customTheme);
    });
  });

  describe("shared global registry state", () => {
    it("keeps registration state on a globalThis singleton so duplicate library copies share it", () => {
      registerCustomTheme("shared-theme", { color: ["#shared"] });

      const globalState = (globalThis as Record<string, unknown>)[
        "__react_use_echarts_theme_state_v4__"
      ] as { knownThemeNames: Set<string> };

      expect(globalState.knownThemeNames.has("shared-theme")).toBe(true);
      expect(isKnownTheme("shared-theme")).toBe(true);
    });

    it("uses a versioned key, so a v3 copy of the library keeps its own state", () => {
      expect("__react_use_echarts_theme_state__" in globalThis).toBe(false);
    });
  });

  describe("resolveTheme", () => {
    it("maps nullish and non-theme values to the default theme", () => {
      expect(resolveTheme(undefined)).toBeNull();
      expect(resolveTheme(null)).toBeNull();
      expect(resolveTheme(true)).toBeNull();
    });

    it("passes names and theme objects through", () => {
      const theme = { color: ["#111"] };
      expect(resolveTheme("dark")).toBe("dark");
      expect(resolveTheme("anything")).toBe("anything");
      expect(resolveTheme(theme)).toBe(theme);
    });

    it("treats light as the default theme unless the app registered one under that name", () => {
      expect(resolveTheme("light")).toBeNull();
      registerCustomTheme("light", { color: ["#fff"] });
      expect(resolveTheme("light")).toBe("light");
    });
  });

  describe("isThemeRegistered", () => {
    it("knows ECharts' own themes and the ones registered through the library", () => {
      expect(isThemeRegistered("dark")).toBe(true);
      expect(isThemeRegistered("default")).toBe(true);
      // Built-in names are not registered until their registrar ran.
      expect(isThemeRegistered("macarons")).toBe(false);
      expect(isThemeRegistered("light")).toBe(false);
      expect(isThemeRegistered("mine")).toBe(false);

      registerCustomTheme("mine", {});
      markBuiltinThemeRegistered("macarons");
      expect(isThemeRegistered("mine")).toBe(true);
      expect(isThemeRegistered("macarons")).toBe(true);
    });
  });

  describe("__resetThemeStateForTesting__", () => {
    it("should forget names registered through the library", () => {
      registerCustomTheme("to-forget", {});
      __resetThemeStateForTesting__();
      expect(isKnownTheme("to-forget")).toBe(false);
    });
  });
});
