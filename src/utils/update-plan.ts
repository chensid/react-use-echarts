/*! The option-update planner (utils/update-plan) is adapted from vue-echarts, (c) 2016-present GU Yiling & ECOMFE, MIT License. See THIRD-PARTY-NOTICES.md in this package. */

import { ComponentModel } from "echarts/core";

/**
 * Decides how a new declarative `option` has to be passed to `setOption` so
 * the chart ends up showing exactly that option.
 *
 * ECharts merges by default, and a merge cannot take anything away: a series
 * dropped from the array, a component that is gone, a nested key that was
 * removed all stay on the chart. The planner compares the *shape* of the new
 * option with the shape of the previous one and picks the cheapest update that
 * still removes what was dropped:
 *
 *   - nothing was removed            → a plain merge (keeps transitions and
 *                                      interaction state such as zoom)
 *   - a component array lost items   → `replaceMerge` for that component type
 *   - anything a merge can't express → `notMerge`
 *
 * 决定新的声明式 option 应以何种方式传给 `setOption`，使图表恰好呈现该 option。ECharts 默认
 * 合并，而合并无法移除任何内容；这里对比新旧 option 的结构，选择仍能移除被删内容的最小更新。
 */

interface ObjectShape {
  [key: string]: Shape | undefined;
}
type Shape = true | ObjectShape | ItemShape[];
interface ItemShape {
  id: string | undefined;
  name: string | undefined;
  /** Graphic elements cannot merge a change of type or parent. */
  type?: string | undefined;
  parentId?: string | undefined;
  /**
   * The value that decides which option unit applies: a media rule's `query`,
   * a timeline's `currentIndex`. Unlike any other value, a change here leaves
   * the previously applied unit's content on the chart.
   */
  unit?: string | undefined;
  /** A hole, `null` or other non-object where a component is expected. */
  hole?: true;
  shape: Shape;
}
type ShapeMode = "option" | "media" | "graphic" | "timeline";
interface AnalysisContext {
  hasAction: boolean;
}

/**
 * Structure of an applied option: component identities and key layout, not
 * the option's values (data arrays are leaves; the exceptions are the two
 * small values that select an option unit — a media rule's `query` and a
 * timeline's `currentIndex`), so keeping it does not retain the option.
 * 已应用 option 的结构签名：只含组件标识与键的布局，不含取值（data 数组是叶子；例外是决定
 * 哪个 option 单元生效的两个值：media 规则的 `query` 与 timeline 的 `currentIndex`）。
 */
export interface OptionSignature {
  /** Top-level arrays and singleton components, summarized per item. */
  collections: Record<string, ItemShape[] | undefined>;
  /** Key layout of top-level plain objects that are not components. */
  objectShapes: Record<string, Shape | undefined>;
  /** Top-level keys whose values are not traversed. */
  leaves: string[];
  /** Whether the option drives graphic elements through `$action`. */
  hasAction: boolean;
  /**
   * The chart is known to hold more than this option: a rebuild was needed
   * while `$action` ruled it out. Set by `planUpdate` (or the caller), and
   * paid by the first update without `$action`.
   */
  owesReset: boolean;
}

/** The `setOption` flags a planned update needs. */
export interface UpdatePlan {
  notMerge: boolean;
  replaceMerge?: string[];
}

const MERGE = 0;
const REPLACE = 1;
const RESET = 2;
type UpdateKind = typeof MERGE | typeof REPLACE | typeof RESET;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value == null || typeof value !== "object") return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === null || prototype === Object.prototype;
}

function toIdentity(value: unknown): string | undefined {
  return typeof value === "string" || typeof value === "number" ? String(value) : undefined;
}

/** A media query as a comparable string; its values are numbers, strings and booleans. */
function toQueryKey(query: unknown): string | undefined {
  if (!isPlainObject(query)) return undefined;
  return Object.keys(query)
    .sort()
    .map((key) => `${key}:${query[key] as string | number | boolean}`)
    .join(";");
}

function buildShape(
  value: unknown,
  context: AnalysisContext,
  mode?: ShapeMode,
): true | ObjectShape {
  if (!isPlainObject(value)) return true;

  const shape = Object.create(null) as ObjectShape;
  for (const key of Object.keys(value)) {
    const child = value[key];
    if (child === undefined) continue;
    if (mode === "graphic") {
      if (key === "$action") context.hasAction = true;
      if ((key === "elements" || key === "children") && Array.isArray(child)) {
        shape[key] = analyzeItems(child, context, "graphic", true);
        continue;
      }
    }
    if (mode === "option") {
      const componentItems = ComponentModel.hasClass(key);
      if (Array.isArray(child) || (componentItems && isPlainObject(child))) {
        shape[key] = analyzeItems(
          Array.isArray(child) ? child : [child],
          context,
          key === "graphic" || key === "timeline" ? key : undefined,
          componentItems,
        );
        continue;
      }
    }
    shape[key] =
      mode === "media" && key === "option"
        ? buildShape(child, context, "option")
        : buildShape(child, context);
  }
  return shape;
}

function analyzeItems(
  items: unknown[],
  context: AnalysisContext,
  mode: ShapeMode | undefined,
  componentItems: boolean,
): ItemShape[] {
  // `Array.from`, not `map`: a hole in a sparse array becomes an entry too.
  return Array.from(items, (item) => {
    const identity = componentItems && isPlainObject(item) ? item : undefined;
    const shape: ItemShape = {
      id: toIdentity(identity?.id),
      name: toIdentity(identity?.name),
      shape: buildShape(item, context, mode),
    };
    if (mode === "graphic") {
      shape.type = toIdentity(identity?.type);
      shape.parentId = toIdentity(identity?.parentId);
    }
    if (identity === undefined && componentItems) shape.hole = true;
    if (mode === "media" && isPlainObject(item)) shape.unit = toQueryKey(item.query);
    // No `currentIndex` is the first option, like 0.
    if (mode === "timeline") shape.unit = toIdentity(identity?.currentIndex) ?? "0";
    return shape;
  });
}

/**
 * Summarize an option. Component items keep their `id` / `name`; graphic
 * element trees and nested option units (`baseOption`, timeline `options`,
 * `media`) are summarized the same way.
 * 生成 option 的结构签名。
 */
export function buildSignature(option: object): OptionSignature {
  const source = option as Record<string, unknown>;
  const context: AnalysisContext = { hasAction: false };
  const collections = Object.create(null) as OptionSignature["collections"];
  const objectShapes = Object.create(null) as OptionSignature["objectShapes"];
  const leaves: string[] = [];

  for (const key of Object.keys(source)) {
    const value = source[key];
    const componentItems = ComponentModel.hasClass(key);
    if (Array.isArray(value) || (componentItems && isPlainObject(value))) {
      const mode =
        key === "options"
          ? "option"
          : key === "media" || key === "graphic" || key === "timeline"
            ? key
            : undefined;
      collections[key] = analyzeItems(
        Array.isArray(value) ? value : [value],
        context,
        mode,
        componentItems,
      );
    } else if (isPlainObject(value)) {
      objectShapes[key] = buildShape(value, context, key === "baseOption" ? "option" : undefined);
    } else if (value !== undefined && !componentItems) {
      leaves.push(key);
    }
  }

  return { collections, objectShapes, leaves, hasAction: context.hasAction, owesReset: false };
}

function hasCollectionRemoval(prev: ItemShape[], next: ItemShape[] | undefined): boolean {
  return next ? next.length < prev.length : prev.length > 0;
}

function itemIdentity(item: ItemShape): string | undefined {
  if (item.id !== undefined) return `id:${item.id}`;
  return item.name !== undefined ? `name:${item.name}` : undefined;
}

function hasIdentityChange(prev: ItemShape[], next: ItemShape[]): boolean {
  // Items past the shorter side are additions or removals, not changes.
  return prev.some((item, index) => {
    const counterpart = next[index];
    return counterpart !== undefined && itemIdentity(item) !== itemIdentity(counterpart);
  });
}

/** Whether every id'd item that exists on both sides kept its position. */
function preservesReplacementOrder(prev: ItemShape[], next: ItemShape[]): boolean {
  const positions = new Map<string, number>();
  prev.forEach((item, index) => {
    if (item.id !== undefined) positions.set(item.id, index);
  });
  return next.every((item, index) => {
    const previousIndex = item.id === undefined ? undefined : positions.get(item.id);
    return previousIndex === undefined || previousIndex === index;
  });
}

function hasShapeRemoval(prev: Shape, next: Shape): boolean {
  if (prev === true || next === true) return false;

  const prevIsCollection = Array.isArray(prev);
  const nextIsCollection = Array.isArray(next);
  if (prevIsCollection || nextIsCollection) {
    return (
      !prevIsCollection ||
      !nextIsCollection ||
      hasCollectionRemoval(prev, next) ||
      hasIdentityChange(prev, next) ||
      compareItemShapes(prev, next) !== MERGE
    );
  }

  for (const key in prev) {
    const nextChild = next[key];
    if (nextChild === undefined || hasShapeRemoval(prev[key] as Shape, nextChild)) return true;
  }
  return false;
}

function compareItemShapes(prev: ItemShape[], next: ItemShape[]): UpdateKind {
  const byId = new Map<string, ItemShape>();
  for (const item of next) {
    if (item.id !== undefined && !byId.has(item.id)) byId.set(item.id, item);
  }

  let kind: UpdateKind = MERGE;
  prev.forEach((item, index) => {
    if (kind === RESET) return;
    // A hole filled or made, whatever the ids say. A new chart closes holes up,
    // while an update keeps an id'd component at the index it has: either way
    // the components after the hole would not sit where `seriesIndex` finds
    // them on a new chart with the same option.
    const slot = next[index];
    if (slot && item.hole !== slot.hole) {
      kind = RESET;
      return;
    }
    const candidate = item.id !== undefined ? byId.get(item.id) : slot;
    if (!candidate) return;
    // Another option unit applies: what the previous one added has to go.
    if (item.unit !== candidate.unit) {
      kind = RESET;
    } else if (
      item.type !== candidate.type ||
      item.parentId !== candidate.parentId ||
      hasShapeRemoval(item.shape, candidate.shape)
    ) {
      // replaceMerge recreates anonymous items but merges items with an
      // explicit id, so a key removed from an id'd item needs a full reset.
      kind = item.id !== undefined ? RESET : REPLACE;
    }
  });
  return kind;
}

function needsGlobalReset(prev: OptionSignature, next: OptionSignature): boolean {
  // aria is only auto-enabled when present while the model is created.
  if (next.objectShapes.aria && !prev.objectShapes.aria) return true;
  // A new non-component array (e.g. `color`) merges into theme/default entries.
  for (const key in next.collections) {
    if (
      !prev.collections[key] &&
      !prev.objectShapes[key] &&
      !prev.leaves.includes(key) &&
      !ComponentModel.hasClass(key)
    ) {
      return true;
    }
  }

  for (const key in prev.objectShapes) {
    const prevShape = prev.objectShapes[key];
    const nextShape = next.objectShapes[key];
    if (prevShape && nextShape) {
      if (hasShapeRemoval(prevShape, nextShape)) return true;
    } else if (!next.leaves.includes(key)) {
      return true;
    }
  }

  return prev.leaves.some(
    (key) =>
      !next.leaves.includes(key) &&
      next.collections[key] === undefined &&
      next.objectShapes[key] === undefined,
  );
}

function compareCollection(prev: ItemShape[], next: ItemShape[] | undefined): UpdateKind {
  const kind = next ? compareItemShapes(prev, next) : MERGE;
  if (kind === RESET) return kind;
  if (
    kind === MERGE &&
    !hasCollectionRemoval(prev, next) &&
    !(next && hasIdentityChange(prev, next))
  ) {
    return MERGE;
  }
  return next && !preservesReplacementOrder(prev, next) ? RESET : REPLACE;
}

/** The top-level arrays of option units: media rules and timeline options. */
const isUnitList = (key: string): boolean => key === "media" || key === "options";

/** Whether ECharts applies the option in several passes: media rules or timeline options. */
function hasOptionUnits(signature: OptionSignature): boolean {
  return "media" in signature.collections || "options" in signature.collections;
}

/**
 * Plan the update from the option summarized by `prev` to `next`. Falls back to
 * `notMerge: true` whenever the change is more than `replaceMerge` can express.
 *
 * Two cases narrow what is available:
 *   - Media rules / timeline options. ECharts passes one `replaceMerge` to
 *     every option unit it applies, and a unit that does not list the type
 *     then removes all of its components — so with units around, a removal
 *     is always a reset. So is anything that changes which unit applies (the
 *     number or queries of the rules, the number of timeline options, the
 *     timeline's `currentIndex`): the unit applied before stays merged in.
 *   - Graphic `$action`. The action targets the existing element tree, so the
 *     option is never reset and its `graphic` is never replaced. Component
 *     arrays are replaced instead, which removes what left them (an id'd item
 *     keeps its old index). What only a reset could do stays undone — a key
 *     removed from an id'd item or from a top-level setting, any removal next
 *     to media rules or timeline options — and is recorded on `next` as
 *     `owesReset`, which the first update without `$action` pays.
 * 规划从 `prev` 所代表的 option 到 `next` 的更新；变化超出 `replaceMerge` 的表达能力时回退到
 * `notMerge: true`。存在 media / timeline options 时，移除以及任何改变「哪个单元生效」的变化
 * 一律整体重置；使用 graphic `$action` 时从不重置，改为替换组件数组，未能完成的部分记为
 * `owesReset`，由下一次不含 `$action` 的更新补做。
 */
export function planUpdate(prev: OptionSignature, next: OptionSignature): UpdatePlan {
  if (prev.owesReset && !next.hasAction) return { notMerge: true };

  let reset = needsGlobalReset(prev, next);
  const replaceMerge: string[] = [];
  for (const key in prev.collections) {
    const previous = prev.collections[key]!;
    const collection = next.collections[key];
    const kind = compareCollection(previous, collection);
    if (!ComponentModel.hasClass(key)) {
      // Removing even an empty setting array can expose theme/default entries.
      reset ||=
        !collection || kind !== MERGE || (isUnitList(key) && collection.length !== previous.length);
    } else {
      reset ||= kind === RESET;
      if (kind !== MERGE && !(next.hasAction && key === "graphic")) replaceMerge.push(key);
    }
  }

  const units = hasOptionUnits(prev) || hasOptionUnits(next);
  reset ||= units && replaceMerge.length > 0;
  if (next.hasAction) {
    next.owesReset = prev.owesReset || reset;
    reset = false;
  }

  return reset || units || !replaceMerge.length
    ? { notMerge: reset }
    : { notMerge: false, replaceMerge: replaceMerge.sort() };
}
