import { describe, it, expect, vi, beforeEach, afterEach } from "vite-plus/test";
import {
  acquireCachedInstance,
  getCachedInstance,
  setCachedInstance,
  releaseCachedInstance,
  settleCachedInstance,
  getReferenceCount,
  clearInstanceCache,
} from "../../utils/instance-cache";
import { addToGroup, clearGroups, getGroupInstances } from "../../utils/connect";
import type { ECharts } from "echarts/core";
import { createMockInstance as createBaseMockInstance, withNodeEnv } from "../helpers";

function createMockInstance() {
  return createBaseMockInstance() as unknown as ECharts;
}

// MutationObserver callbacks are delivered asynchronously.
function waitForMutations() {
  return new Promise<void>((resolve) => setTimeout(resolve, 0));
}

describe("instance-cache utilities", () => {
  beforeEach(() => {
    clearInstanceCache();
    vi.clearAllMocks();
  });

  describe("getCachedInstance", () => {
    it("should return undefined for uncached element", () => {
      const element = document.createElement("div");
      expect(getCachedInstance(element)).toBeUndefined();
    });

    it("should return cached instance", () => {
      const element = document.createElement("div");
      const instance = createMockInstance();

      setCachedInstance(element, instance);

      expect(getCachedInstance(element)).toBe(instance);
    });
  });

  describe("setCachedInstance", () => {
    it("should cache new instance with ref count 1", () => {
      const element = document.createElement("div");
      const instance = createMockInstance();

      const result = setCachedInstance(element, instance);

      expect(result).toBe(instance);
      expect(getReferenceCount(element)).toBe(1);
    });

    it("should increment ref count for existing element with same instance", () => {
      const element = document.createElement("div");
      const instance = createMockInstance();
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

      setCachedInstance(element, instance);
      const result = setCachedInstance(element, instance);

      expect(result).toBe(instance);
      expect(getReferenceCount(element)).toBe(2);
      expect(warnSpy).not.toHaveBeenCalled();
      warnSpy.mockRestore();
    });

    it("should warn and keep the cached instance when called with a different one", () => {
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
      withNodeEnv("development", () => {
        const element = document.createElement("div");
        const instance1 = createMockInstance();
        const instance2 = createMockInstance();

        setCachedInstance(element, instance1);
        const result = setCachedInstance(element, instance2);

        expect(result).toBe(instance1);
        expect(getReferenceCount(element)).toBe(2);
        expect(warnSpy).toHaveBeenCalledWith(
          expect.stringContaining("called with a different instance"),
        );
      });
    });
  });

  describe("releaseCachedInstance", () => {
    it("should still dispose when leaving the group throws", () => {
      const element = document.createElement("div");
      const instance = createMockInstance();
      const groupError = new Error("group read failed");
      Object.defineProperty(instance, "group", {
        get() {
          throw groupError;
        },
      });
      setCachedInstance(element, instance);

      releaseCachedInstance(element);
      expect(() => settleCachedInstance(element)).toThrow(groupError);
      expect(instance.dispose).toHaveBeenCalledTimes(1);
      expect(getCachedInstance(element)).toBeUndefined();
    });

    it("should decrement ref count", () => {
      const element = document.createElement("div");
      const instance = createMockInstance();

      setCachedInstance(element, instance);
      setCachedInstance(element, instance); // refCount = 2

      releaseCachedInstance(element);

      expect(getReferenceCount(element)).toBe(1);
      expect(instance.dispose).not.toHaveBeenCalled();
    });

    it("should keep the instance idle when ref count reaches zero", () => {
      const element = document.createElement("div");
      const instance = createMockInstance();

      setCachedInstance(element, instance);
      releaseCachedInstance(element);
      releaseCachedInstance(element); // already idle: the count does not go negative

      expect(instance.dispose).not.toHaveBeenCalled();
      expect(getCachedInstance(element)).toBe(instance);
      expect(getReferenceCount(element)).toBe(0);
    });

    it("should dispose and remove an idle instance when settled", () => {
      const element = document.createElement("div");
      const instance = createMockInstance();

      setCachedInstance(element, instance);
      releaseCachedInstance(element);
      settleCachedInstance(element);

      expect(instance.dispose).toHaveBeenCalled();
      expect(getCachedInstance(element)).toBeUndefined();
      expect(getReferenceCount(element)).toBe(0);
    });

    it("should handle releasing non-cached element", () => {
      const element = document.createElement("div");
      // Should not throw
      releaseCachedInstance(element);
      expect(getReferenceCount(element)).toBe(0);
    });

    it("should clear cache bookkeeping in finally even when dispose throws", () => {
      // dispose doesn't throw on real ECharts, but cache bookkeeping is a
      // critical invariant — a stale entry would let later mounts reuse a
      // half-disposed instance.
      const element = document.createElement("div");
      const instance = createMockInstance();
      (instance.dispose as unknown as ReturnType<typeof vi.fn>).mockImplementation(() => {
        throw new Error("dispose failed");
      });

      setCachedInstance(element, instance);

      releaseCachedInstance(element);
      expect(() => settleCachedInstance(element)).toThrow("dispose failed");
      expect(getCachedInstance(element)).toBeUndefined();
      expect(getReferenceCount(element)).toBe(0);
    });
  });

  describe("clearInstanceCache", () => {
    it("should dispose all tracked instances", () => {
      const el1 = document.createElement("div");
      const el2 = document.createElement("div");
      const instance1 = createMockInstance();
      const instance2 = createMockInstance();

      setCachedInstance(el1, instance1);
      setCachedInstance(el2, instance2);

      clearInstanceCache();

      expect(instance1.dispose).toHaveBeenCalled();
      expect(instance2.dispose).toHaveBeenCalled();
      expect(getCachedInstance(el1)).toBeUndefined();
      expect(getCachedInstance(el2)).toBeUndefined();
    });

    it("should continue clearing remaining instances when one dispose throws", () => {
      const el1 = document.createElement("div");
      const el2 = document.createElement("div");
      const instance1 = createMockInstance();
      const instance2 = createMockInstance();
      (instance1.dispose as unknown as ReturnType<typeof vi.fn>).mockImplementation(() => {
        throw new Error("instance1 dispose failed");
      });

      setCachedInstance(el1, instance1);
      setCachedInstance(el2, instance2);

      // A per-instance failure must not strand the rest, and the cache is
      // still emptied so subsequent tests start clean.
      expect(() => clearInstanceCache()).not.toThrow();
      expect(instance2.dispose).toHaveBeenCalled();
      expect(getCachedInstance(el1)).toBeUndefined();
      expect(getCachedInstance(el2)).toBeUndefined();
    });

    it("should leave group memberships before disposing", () => {
      // Without leaveGroup integration, clearInstanceCache disposes instances
      // but leaves stale references in groupMembers until pruneDisposed runs.
      clearGroups();

      const element = document.createElement("div");
      const instance = createMockInstance();
      setCachedInstance(element, instance);
      addToGroup(instance, "g1");

      expect(getGroupInstances("g1")).toContain(instance);

      clearInstanceCache();

      // The instance is gone from the group registry without relying on
      // pruneDisposed's lazy cleanup.
      expect(getGroupInstances("g1")).not.toContain(instance);
    });
  });

  describe("acquireCachedInstance", () => {
    it("returns nothing for an element without an instance", () => {
      expect(acquireCachedInstance(document.createElement("div"), "k")).toBeUndefined();
    });

    it("shares an instance other hooks still hold, whatever the key", () => {
      const element = document.createElement("div");
      const instance = createMockInstance();
      setCachedInstance(element, instance, "k1");

      expect(acquireCachedInstance(element, "k2")).toEqual({ instance, revived: false });
      expect(getReferenceCount(element)).toBe(2);
      expect(instance.dispose).not.toHaveBeenCalled();
    });

    it("revives an idle instance cached under the same key", () => {
      const element = document.createElement("div");
      const instance = createMockInstance();
      setCachedInstance(element, instance, "k");
      releaseCachedInstance(element);

      expect(acquireCachedInstance(element, "k")).toEqual({ instance, revived: true });
      expect(getReferenceCount(element)).toBe(1);
      expect(instance.dispose).not.toHaveBeenCalled();
    });

    it("disposes an idle instance cached under another key", () => {
      const element = document.createElement("div");
      const instance = createMockInstance();
      setCachedInstance(element, instance, "canvas");
      releaseCachedInstance(element);

      expect(acquireCachedInstance(element, "svg")).toBeUndefined();
      expect(instance.dispose).toHaveBeenCalledTimes(1);
      expect(getCachedInstance(element)).toBeUndefined();
    });
  });

  describe("settleCachedInstance", () => {
    // What React does to a subtree inside <Activity mode="hidden">.
    function hide(element: HTMLElement) {
      element.style.setProperty("display", "none", "important");
    }

    function mountIdle(parent: HTMLElement = document.body) {
      const element = document.createElement("div");
      parent.appendChild(element);
      const instance = createMockInstance();
      setCachedInstance(element, instance, "k");
      releaseCachedInstance(element);
      return { element, instance };
    }

    afterEach(() => {
      document.body.replaceChildren();
    });

    it("is a no-op for an unknown element and for an instance still held", () => {
      settleCachedInstance(document.createElement("div"));

      const element = document.createElement("div");
      const instance = createMockInstance();
      setCachedInstance(element, instance);
      settleCachedInstance(element, true);
      expect(instance.dispose).not.toHaveBeenCalled();
    });

    it("disposes a connected, visible idle instance", () => {
      const { element, instance } = mountIdle();
      settleCachedInstance(element);
      expect(instance.dispose).toHaveBeenCalledTimes(1);
    });

    it("keeps an idle instance whose connected container React hid", () => {
      const { element, instance } = mountIdle();
      hide(element);

      settleCachedInstance(element);

      expect(instance.dispose).not.toHaveBeenCalled();
      expect(getCachedInstance(element)).toBe(instance);
    });

    it("treats a hidden ancestor like a hidden container", () => {
      const wrapper = document.createElement("section");
      document.body.appendChild(wrapper);
      const { element, instance } = mountIdle(wrapper);
      hide(wrapper);

      settleCachedInstance(element);

      expect(instance.dispose).not.toHaveBeenCalled();
    });

    it("treats a hidden shadow host like a hidden ancestor", () => {
      const host = document.createElement("section");
      document.body.appendChild(host);
      const inner = document.createElement("div");
      host.attachShadow({ mode: "open" }).appendChild(inner);
      const { element, instance } = mountIdle(inner);
      // What React does to the host of a chart portaled into its shadow root.
      hide(host);

      settleCachedInstance(element);

      expect(instance.dispose).not.toHaveBeenCalled();
      expect(getCachedInstance(element)).toBe(instance);
      host.remove();
    });

    it("disposes a hidden container that is not in the document", () => {
      const element = document.createElement("div");
      const instance = createMockInstance();
      setCachedInstance(element, instance);
      releaseCachedInstance(element);
      hide(element);

      settleCachedInstance(element);

      expect(instance.dispose).toHaveBeenCalledTimes(1);
    });

    it("disposes a hidden instance when forced", () => {
      const { element, instance } = mountIdle();
      hide(element);

      settleCachedInstance(element, true);

      expect(instance.dispose).toHaveBeenCalledTimes(1);
      expect(getCachedInstance(element)).toBeUndefined();
    });

    it("hands a parked instance back on the next acquire", () => {
      const { element, instance } = mountIdle();
      hide(element);
      settleCachedInstance(element);

      expect(acquireCachedInstance(element, "k")).toEqual({ instance, revived: true });

      // No longer parked: removing it from the document now disposes nothing.
      element.remove();
      return waitForMutations().then(() => {
        expect(instance.dispose).not.toHaveBeenCalled();
      });
    });

    it("disposes a parked instance once its container leaves the document", async () => {
      const first = mountIdle();
      const second = mountIdle();
      hide(first.element);
      hide(second.element);
      settleCachedInstance(first.element);
      settleCachedInstance(second.element);

      first.element.remove();
      await waitForMutations();

      expect(first.instance.dispose).toHaveBeenCalledTimes(1);
      expect(getCachedInstance(first.element)).toBeUndefined();
      // Still in the document, still hidden: still parked.
      expect(second.instance.dispose).not.toHaveBeenCalled();

      second.element.remove();
      await waitForMutations();
      expect(second.instance.dispose).toHaveBeenCalledTimes(1);
    });

    it("notices a removal inside a shadow tree, and the removal of the shadow host", async () => {
      const mountInShadow = () => {
        const host = document.createElement("div");
        document.body.appendChild(host);
        const root = host.attachShadow({ mode: "open" });
        const { element, instance } = mountIdle(root as unknown as HTMLElement);
        hide(element);
        settleCachedInstance(element);
        return { host, element, instance };
      };
      const inner = mountInShadow();
      const outer = mountInShadow();

      // Only the shadow root changes: a document-level observer sees nothing.
      inner.element.remove();
      await waitForMutations();
      expect(inner.instance.dispose).toHaveBeenCalledTimes(1);
      expect(outer.instance.dispose).not.toHaveBeenCalled();

      // Only the document changes: the shadow root's own observer sees nothing.
      outer.host.remove();
      await waitForMutations();
      expect(outer.instance.dispose).toHaveBeenCalledTimes(1);
      inner.host.remove();
    });

    it("logs when disposing a parked instance fails, and still evicts it", async () => {
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      const { element, instance } = mountIdle();
      const failure = new Error("dispose failed");
      (instance.dispose as unknown as ReturnType<typeof vi.fn>).mockImplementation(() => {
        throw failure;
      });
      hide(element);
      settleCachedInstance(element);

      element.remove();
      await waitForMutations();

      expect(errorSpy).toHaveBeenCalledWith(
        "react-use-echarts: disposing a hidden chart failed:",
        failure,
      );
      expect(getCachedInstance(element)).toBeUndefined();
    });

    it("drops parked instances when the cache is cleared", async () => {
      const { element, instance } = mountIdle();
      hide(element);
      settleCachedInstance(element);

      clearInstanceCache();
      expect(instance.dispose).toHaveBeenCalledTimes(1);

      element.remove();
      await waitForMutations();
      expect(instance.dispose).toHaveBeenCalledTimes(1);
    });

    it("parks without watching where MutationObserver is unavailable", () => {
      const original = globalThis.MutationObserver;
      // @ts-expect-error — simulate an environment without MutationObserver.
      delete globalThis.MutationObserver;
      try {
        const { element, instance } = mountIdle();
        hide(element);
        settleCachedInstance(element);
        expect(getCachedInstance(element)).toBe(instance);
      } finally {
        globalThis.MutationObserver = original;
      }
    });
  });

  describe("releaseCachedInstance disposal protocol", () => {
    it("should leave group before disposing when refCount hits zero", () => {
      clearGroups();

      const element = document.createElement("div");
      const instance = createMockInstance();
      setCachedInstance(element, instance);
      addToGroup(instance, "released-group");

      expect(getGroupInstances("released-group")).toContain(instance);

      releaseCachedInstance(element);
      settleCachedInstance(element);

      // Centralized protocol: release path drops group ownership before
      // dispose so groupMembers doesn't carry a disposed reference.
      expect(getGroupInstances("released-group")).not.toContain(instance);
      expect(instance.dispose).toHaveBeenCalled();
    });

    it("should preserve group while refCount remains above zero", () => {
      clearGroups();

      const element = document.createElement("div");
      const instance = createMockInstance();
      // Two consumers — refCount becomes 2.
      setCachedInstance(element, instance);
      setCachedInstance(element, instance);
      addToGroup(instance, "shared-group");

      // First release decrements to 1: settling is a no-op, no dispose, no leaveGroup.
      releaseCachedInstance(element);
      settleCachedInstance(element);
      expect(instance.dispose).not.toHaveBeenCalled();
      expect(getGroupInstances("shared-group")).toContain(instance);

      // Last release + settle disposes and leaves the group.
      releaseCachedInstance(element);
      settleCachedInstance(element);
      expect(instance.dispose).toHaveBeenCalled();
      expect(getGroupInstances("shared-group")).not.toContain(instance);
    });
  });

  describe("getReferenceCount", () => {
    it("should return 0 for uncached element", () => {
      const element = document.createElement("div");
      expect(getReferenceCount(element)).toBe(0);
    });

    it("should return correct ref count", () => {
      const element = document.createElement("div");
      const instance = createMockInstance();

      setCachedInstance(element, instance);
      expect(getReferenceCount(element)).toBe(1);

      setCachedInstance(element, instance);
      expect(getReferenceCount(element)).toBe(2);

      releaseCachedInstance(element);
      expect(getReferenceCount(element)).toBe(1);
    });
  });
});
