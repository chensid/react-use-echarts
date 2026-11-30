import type { ECharts } from "echarts/core";
import { leaveGroup } from "./connect";

/**
 * Cache entry for ECharts instance
 * ECharts 实例缓存条目
 */
interface CacheEntry {
  instance: ECharts;
  /** Hooks currently holding the instance. `0` means idle: released, not yet settled. */
  refCount: number;
  /** Structural identity (renderer, init options, …); an idle entry is only revived by an equal key. */
  key: string;
}

/**
 * ECharts instances by container element, reference-counted so hooks sharing
 * an element don't dispose it early. A plain Map: an entry lives until it is
 * settled, and clearInstanceCache iterates it.
 *
 * Releasing and disposing are two steps. `releaseCachedInstance` (from the
 * hook's layout-effect cleanup) only drops the reference; the entry then sits
 * idle until one of these happens:
 *
 *   - the hook's layout effect runs again and re-acquires it — a structural
 *     change (different key) disposes it first, the same key revives it;
 *   - `settleCachedInstance` (from the hook's passive-effect cleanup) decides:
 *     dispose, or keep it *parked* when React merely hid the container.
 *
 * React hides an `<Activity mode="hidden">` subtree by cleaning up its effects
 * and setting an inline `display: none` on the DOM it keeps. By passive-cleanup
 * time a real unmount has already detached the element, while a hidden one is
 * still connected and carries that inline style — that is the whole test. A
 * parked instance keeps its zoom, legend selection and appended data, and the
 * hook picks it up again when the subtree is shown. Nothing notifies a hidden
 * subtree that is later deleted, so parked elements are watched and disposed
 * once they leave the document.
 *
 * 按容器元素缓存的 ECharts 实例（引用计数）。释放与销毁分两步：layout effect 清理只减引用，
 * 条目随后处于空闲状态，直到被重新获取（结构变化先销毁，key 相同则复用），或由 passive effect
 * 清理决定销毁还是“停放”。React 隐藏 `<Activity>` 子树时会清理 effect 并给保留的 DOM 加上内联
 * `display: none`：此时元素仍在文档中，据此保留实例及其交互状态；被隐藏后又被删除的子树不会
 * 再收到任何通知，因此停放的元素由 MutationObserver 监视，离开文档即销毁。
 */
const instanceCache = new Map<HTMLElement, CacheEntry>();

/** Idle entries kept alive while React hides their element. */
const parked = new Map<HTMLElement, CacheEntry>();
let parkedObserver: MutationObserver | undefined;

/**
 * Get cached instance for element
 * 获取元素的缓存实例
 */
export function getCachedInstance(element: HTMLElement): ECharts | undefined {
  return instanceCache.get(element)?.instance;
}

/**
 * Disposal protocol: leave any group membership, then dispose. Every dispose
 * path goes through here so connect.ts' `groupMembers` never holds a stale
 * reference.
 * 集中表达"离组 + dispose"协议，避免 groupMembers 残留过期引用。
 */
function performDispose(instance: ECharts): void {
  try {
    leaveGroup(instance);
  } finally {
    // Dispose even if leaving fails: the caller evicts the entry either way, and
    // a live instance nothing tracks would leak in ECharts' own registry.
    instance.dispose();
  }
}

function stopWatchingParked(): void {
  if (parked.size > 0) return;
  parkedObserver?.disconnect();
  parkedObserver = undefined;
}

/** Dispose and evict an entry, whatever its state. */
function evict(element: HTMLElement, entry: CacheEntry): void {
  parked.delete(element);
  stopWatchingParked();
  // Evict even if dispose throws, so the next mount can't reuse a broken instance.
  try {
    performDispose(entry.instance);
  } finally {
    instanceCache.delete(element);
  }
}

function sweepParked(): void {
  for (const [element, entry] of parked) {
    if (element.isConnected) continue;
    try {
      evict(element, entry);
    } catch (error) {
      // No hook is left to route this to.
      console.error("react-use-echarts: disposing a hidden chart failed:", error);
    }
  }
}

function park(element: HTMLElement, entry: CacheEntry): void {
  parked.set(element, entry);
  if (typeof MutationObserver === "undefined") return;
  parkedObserver ??= new MutationObserver(sweepParked);
  // An observer on a document sees nothing inside a shadow tree, and one on a
  // shadow root nothing outside it: watch every root between the element and
  // its document, so both a removal inside the tree and the removal of a
  // shadow host are noticed. Observing a node again changes nothing.
  for (
    let root: Node | undefined = element.getRootNode();
    root;
    root = (root as Partial<ShadowRoot>).host?.getRootNode()
  ) {
    parkedObserver.observe(root, { childList: true, subtree: true });
  }
}

/**
 * Whether the element, or an ancestor, is hidden the way React hides a
 * subtree. Ancestors include the hosts of the shadow trees the element is in:
 * hiding a host hides a chart portaled into its shadow root.
 */
function isHiddenInline(element: HTMLElement): boolean {
  for (
    let node: Node | null | undefined = element;
    node;
    node = node.parentNode ?? (node as Partial<ShadowRoot>).host
  ) {
    if ((node as Partial<HTMLElement>).style?.display === "none") return true;
  }
  return false;
}

/**
 * Take a reference to the instance cached for `element`, if there is one that
 * `key` may use. An idle entry with another key belongs to a configuration that
 * no longer applies and is disposed (nothing is returned); an idle entry with
 * the same key is revived. An entry other hooks still hold is shared as-is.
 * 获取元素上已缓存的实例（若可用）。key 不同的空闲条目属于已失效的配置，直接销毁；key 相同的
 * 空闲条目被复用；仍被其他 hook 持有的条目按原样共享。
 */
export function acquireCachedInstance(
  element: HTMLElement,
  key: string,
): { instance: ECharts; revived: boolean } | undefined {
  const entry = instanceCache.get(element);
  if (!entry) return undefined;

  if (entry.refCount > 0) {
    entry.refCount += 1;
    return { instance: entry.instance, revived: false };
  }

  if (entry.key !== key) {
    evict(element, entry);
    return undefined;
  }

  parked.delete(element);
  stopWatchingParked();
  entry.refCount = 1;
  return { instance: entry.instance, revived: true };
}

/**
 * Cache `instance` for `element`, or bump the reference count of the instance
 * already cached there (which is returned).
 * 缓存实例，或为已缓存的实例增加引用计数（返回已缓存的实例）。
 */
export function setCachedInstance(element: HTMLElement, instance: ECharts, key = ""): ECharts {
  const existing = instanceCache.get(element);

  if (existing) {
    if (
      process.env.NODE_ENV !== "production" &&
      process.env.NODE_ENV !== "test" &&
      existing.instance !== instance
    ) {
      console.warn(
        "react-use-echarts: setCachedInstance called with a different instance for an already-cached element; " +
          "the new instance is ignored and the cached one is reused.",
      );
    }
    existing.refCount += 1;
    return existing.instance;
  }

  instanceCache.set(element, { instance, refCount: 1, key });
  return instance;
}

/**
 * Drop one reference. The instance is not disposed here: an entry nobody holds
 * stays idle until it is re-acquired or settled.
 * 减少一次引用。此处不销毁实例：无人持有的条目保持空闲，直到被重新获取或结算。
 */
export function releaseCachedInstance(element: HTMLElement): void {
  const entry = instanceCache.get(element);
  if (entry && entry.refCount > 0) entry.refCount -= 1;
}

/**
 * Decide what happens to an idle entry: keep it parked while React hides its
 * (still connected) container, dispose it otherwise. `force` always disposes.
 * A no-op while any hook still holds the instance.
 * 结算空闲条目：容器仍在文档中且被 React 隐藏时停放，否则销毁；`force` 总是销毁。
 * 仍有 hook 持有实例时为 no-op。
 */
export function settleCachedInstance(element: HTMLElement, force = false): void {
  const entry = instanceCache.get(element);
  if (!entry || entry.refCount > 0) return;

  if (!force && element.isConnected && isHiddenInline(element)) {
    park(element, entry);
    return;
  }
  evict(element, entry);
}

/**
 * Get reference count for element (0 if not cached)
 * 获取元素的引用计数（未缓存时为 0）
 */
export function getReferenceCount(element: HTMLElement): number {
  return instanceCache.get(element)?.refCount ?? 0;
}

/**
 * Clear all cached instances, disposing any that are still alive. Best-effort:
 * one failing dispose doesn't strand the rest.
 * 清除所有缓存实例，dispose 所有仍存活的实例；单个失败不影响其余实例。
 */
export function clearInstanceCache(): void {
  for (const { instance } of instanceCache.values()) {
    try {
      performDispose(instance);
    } catch {
      // Keep disposing the remaining entries.
    }
  }
  instanceCache.clear();
  parked.clear();
  stopWatchingParked();
}
