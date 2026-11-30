import { describe, it, expect, vi } from "vite-plus/test";
import { buildSignature, planUpdate } from "../../utils/update-plan";

vi.mock("echarts/core", async () => (await import("../helpers")).echartsCoreMock());

function plan(prev: object, next: object) {
  return planUpdate(buildSignature(prev), buildSignature(next));
}

const line = (data: number[], extra?: object) => ({ type: "line", data, ...extra });

describe("buildSignature", () => {
  it("summarizes structure without keeping option values", () => {
    const signature = buildSignature({
      color: ["#111"],
      animation: false,
      textStyle: { fontSize: 12 },
      xAxis: { type: "category", data: ["a", "b"] },
      series: [{ id: "s1", name: "A", type: "line", data: [1, 2, 3], label: { show: true } }],
      undefinedKey: undefined,
    });

    expect(signature.leaves).toEqual(["animation"]);
    expect(Object.keys(signature.objectShapes)).toEqual(["textStyle"]);
    expect(Object.keys(signature.collections)).toEqual(["color", "xAxis", "series"]);
    expect(signature.collections.series).toEqual([
      // `data` is an array, so it is a leaf: its values are never walked.
      {
        id: "s1",
        name: "A",
        shape: { id: true, name: true, type: true, data: true, label: { show: true } },
      },
    ]);
    // A singleton component is treated as a one-item collection.
    expect(signature.collections.xAxis).toHaveLength(1);
    expect(signature.hasAction).toBe(false);
    expect(JSON.stringify(signature)).not.toContain("#111");
  });

  it("uses numeric ids and names as identities and ignores other types", () => {
    const { collections } = buildSignature({
      series: [{ id: 7, name: 3 }, { id: {}, name: null }, "not-an-object"],
    });
    expect(collections.series!.map(({ id, name }) => [id, name])).toEqual([
      ["7", "3"],
      [undefined, undefined],
      [undefined, undefined],
    ]);
  });

  it("skips undefined values at every level", () => {
    const signature = buildSignature({
      textStyle: { fontSize: 12, color: undefined },
      series: [{ type: "line", label: undefined }],
    });
    expect(signature.objectShapes.textStyle).toEqual({ fontSize: true });
    expect(signature.collections.series![0]!.shape).toEqual({ type: true });
  });

  it("summarizes graphic elements inside a nested option unit", () => {
    const signature = buildSignature({
      baseOption: { graphic: [{ type: "group", children: [{ type: "rect", $action: "merge" }] }] },
    });
    const base = signature.objectShapes.baseOption as Record<string, Array<{ type?: string }>>;
    expect(base.graphic![0]!.type).toBe("group");
    expect(signature.hasAction).toBe(true);
  });

  it("flags graphic options that use $action", () => {
    expect(
      buildSignature({ graphic: { elements: [{ id: "a", type: "rect", $action: "merge" }] } })
        .hasAction,
    ).toBe(true);
    expect(buildSignature({ graphic: [{ type: "rect", $action: "remove" }] }).hasAction).toBe(true);
    expect(buildSignature({ graphic: [{ type: "rect" }] }).hasAction).toBe(false);
  });

  it("summarizes nested option units", () => {
    const signature = buildSignature({
      baseOption: { series: [{ id: "s" }], title: { text: "t" } },
      options: [{ series: [{ id: "s" }, { id: "t" }] }],
      media: [{ query: { maxWidth: 500 }, option: { series: [{ id: "s" }] } }],
    });
    const base = signature.objectShapes.baseOption as Record<string, unknown>;
    expect(Array.isArray(base.series)).toBe(true);
    expect(Array.isArray(base.title)).toBe(true);
    const [timelineOption] = signature.collections.options!;
    expect(Array.isArray((timelineOption!.shape as Record<string, unknown>).series)).toBe(true);
    const [mediaItem] = signature.collections.media!;
    const mediaShape = mediaItem!.shape as Record<string, Record<string, unknown>>;
    expect(Array.isArray(mediaShape.option!.series)).toBe(true);
  });
});

describe("planUpdate", () => {
  describe("plain merges", () => {
    it("merges when only values change", () => {
      expect(plan({ series: [line([1, 2])] }, { series: [line([3, 4])] })).toEqual({
        notMerge: false,
      });
    });

    it("merges when things are only added", () => {
      expect(
        plan(
          { series: [line([1])] },
          { title: { text: "t" }, animation: false, series: [line([1], { label: {} }), line([2])] },
        ),
      ).toEqual({ notMerge: false });
    });

    it("merges when a singleton component becomes a one-item array", () => {
      expect(plan({ xAxis: { type: "value" } }, { xAxis: [{ type: "value" }] })).toEqual({
        notMerge: false,
      });
    });
  });

  describe("replaceMerge", () => {
    it("replaces a component type that lost an item", () => {
      expect(plan({ series: [line([1]), line([2])] }, { series: [line([1])] })).toEqual({
        notMerge: false,
        replaceMerge: ["series"],
      });
    });

    it("replaces a component type that disappeared", () => {
      expect(plan({ title: { text: "t" }, series: [line([1])] }, { series: [line([1])] })).toEqual({
        notMerge: false,
        replaceMerge: ["title"],
      });
    });

    it("replaces when an anonymous item lost a nested key", () => {
      expect(
        plan(
          { series: [line([1], { label: { show: true, color: "red" } })] },
          { series: [line([1], { label: { show: true } })] },
        ),
      ).toEqual({ notMerge: false, replaceMerge: ["series"] });
    });

    it("replaces when the identity at a position changed", () => {
      expect(
        plan({ series: [{ name: "A", data: [1] }] }, { series: [{ name: "B", data: [1] }] }),
      ).toEqual({ notMerge: false, replaceMerge: ["series"] });
    });

    it("lists every affected type, sorted", () => {
      expect(
        plan(
          { yAxis: [{}, {}], xAxis: [{}, {}], series: [line([1]), line([2])] },
          { yAxis: [{}], xAxis: [{}], series: [line([1])] },
        ),
      ).toEqual({ notMerge: false, replaceMerge: ["series", "xAxis", "yAxis"] });
    });

    it("replaces anonymous or named items removed from the middle", () => {
      expect(
        plan(
          { series: [{ name: "a" }, { name: "b" }, { name: "c" }] },
          { series: [{ name: "a" }, { name: "c" }] },
        ),
      ).toEqual({ notMerge: false, replaceMerge: ["series"] });
    });

    it("keeps id'd items in place when one of them is removed from the end", () => {
      expect(
        plan(
          { series: [{ id: "a" }, { id: "b" }, { id: "c" }] },
          { series: [{ id: "a" }, { id: "b" }] },
        ),
      ).toEqual({ notMerge: false, replaceMerge: ["series"] });
    });
  });

  describe("notMerge", () => {
    it("resets when a top-level setting is gone", () => {
      expect(plan({ animation: false, series: [] }, { series: [] })).toEqual({ notMerge: true });
      expect(plan({ textStyle: { fontSize: 12 }, series: [] }, { series: [] })).toEqual({
        notMerge: true,
      });
      expect(plan({ color: ["#111"], series: [] }, { series: [] })).toEqual({ notMerge: true });
    });

    it("resets when a nested key of a top-level setting is gone", () => {
      expect(
        plan({ textStyle: { fontSize: 12, color: "red" } }, { textStyle: { fontSize: 12 } }),
      ).toEqual({ notMerge: true });
    });

    it("merges when a top-level setting turns from an object into a plain value", () => {
      expect(plan({ backgroundColor: { type: "linear" } }, { backgroundColor: "#fff" })).toEqual({
        notMerge: false,
      });
    });

    it("resets when a non-component array changes shape", () => {
      expect(plan({ color: ["#111", "#222"] }, { color: ["#111"] })).toEqual({ notMerge: true });
    });

    it("resets when a non-component array appears", () => {
      // It would merge into the theme's palette instead of replacing it.
      expect(plan({ series: [] }, { color: ["#111"], series: [] })).toEqual({ notMerge: true });
      // …but not when it only changes from a plain value or an object.
      expect(plan({ color: "#111" }, { color: ["#111"] })).toEqual({ notMerge: false });
      expect(plan({ color: { a: 1 } }, { color: ["#111"] })).toEqual({ notMerge: true });
    });

    it("resets when aria is introduced", () => {
      expect(plan({ series: [] }, { aria: { enabled: true }, series: [] })).toEqual({
        notMerge: true,
      });
      expect(plan({ aria: { enabled: true } }, { aria: { enabled: false } })).toEqual({
        notMerge: false,
      });
    });

    it("resets when an item with an id lost a nested key", () => {
      // replaceMerge merges items matched by id, so it cannot remove the key.
      expect(
        plan({ series: [{ id: "a", label: { show: true } }] }, { series: [{ id: "a" }] }),
      ).toEqual({ notMerge: true });
    });

    it("resets as soon as one id'd item needs it, whatever follows", () => {
      expect(
        plan(
          { series: [{ id: "a", label: {} }, { id: "b", label: {} }, { id: "c" }] },
          { series: [{ id: "a" }, { id: "b" }, { id: "c" }] },
        ),
      ).toEqual({ notMerge: true });
    });

    it("resets when an id'd item is removed from the middle", () => {
      // replaceMerge keeps an id'd component at its old index, which would
      // leave a hole where the removed one was.
      expect(
        plan(
          { series: [{ id: "a" }, { id: "b" }, { id: "c" }] },
          { series: [{ id: "a" }, { id: "c" }] },
        ),
      ).toEqual({ notMerge: true });
    });

    it("resets when id'd items are reordered", () => {
      expect(
        plan(
          { series: [{ id: "a" }, { id: "b" }, { id: "c" }] },
          { series: [{ id: "b" }, { id: "a" }] },
        ),
      ).toEqual({ notMerge: true });
    });

    it("resets when a nested collection inside a setting changes", () => {
      expect(
        plan(
          { baseOption: { series: [{ id: "a" }, { id: "b" }] } },
          { baseOption: { series: [{ id: "a" }] } },
        ),
      ).toEqual({ notMerge: true });
      expect(
        plan({ baseOption: { series: [{ id: "a" }] } }, { baseOption: { series: { id: "a" } } }),
      ).toEqual({ notMerge: false });
      expect(
        plan(
          { baseOption: { series: [{ name: "a" }] } },
          { baseOption: { series: [{ name: "b" }] } },
        ),
      ).toEqual({ notMerge: true });
      // A collection turning into something that is not one (and back).
      expect(
        plan({ baseOption: { color: ["#111"] } }, { baseOption: { color: { a: 1 } } }),
      ).toEqual({ notMerge: true });
      expect(
        plan({ baseOption: { color: { a: 1 } } }, { baseOption: { color: ["#111"] } }),
      ).toEqual({ notMerge: true });
    });
  });

  describe("graphic", () => {
    it("replaces graphic when an element changes type or parent", () => {
      expect(
        plan(
          { graphic: { elements: [{ type: "rect" }] } },
          { graphic: { elements: [{ type: "circle" }] } },
        ),
      ).toEqual({ notMerge: false, replaceMerge: ["graphic"] });
      expect(
        plan(
          { graphic: [{ id: "g", type: "group", children: [{ id: "c", parentId: "g" }] }] },
          { graphic: [{ id: "g", type: "group", children: [{ id: "c", parentId: "h" }] }] },
        ),
      ).toEqual({ notMerge: true });
    });

    it("never resets, and never replaces graphic, while $action is in use", () => {
      const prev = {
        animation: false,
        graphic: [{ type: "rect" }, { type: "rect" }],
        series: [line([1]), line([2])],
      };
      const next = {
        graphic: [{ type: "rect", $action: "remove" }],
        series: [line([1])],
      };
      expect(plan(prev, next)).toEqual({ notMerge: false, replaceMerge: ["series"] });
    });

    it("replaces id'd component arrays instead of resetting while $action is in use", () => {
      const graphic = { elements: [{ id: "label", type: "text", $action: "merge" }] };
      expect(
        plan(
          { graphic, series: [{ id: "a" }, { id: "b" }, { id: "c" }] },
          { graphic, series: [{ id: "a" }, { id: "c" }] },
        ),
      ).toEqual({ notMerge: false, replaceMerge: ["series"] });
      // A key removed from an id'd item is beyond replaceMerge, but harmless to ask for.
      expect(
        plan(
          { graphic, series: [{ id: "a", label: { show: true } }] },
          { graphic, series: [{ id: "a" }] },
        ),
      ).toEqual({ notMerge: false, replaceMerge: ["series"] });
    });

    it("records what $action left undone, and pays it on the first option without $action", () => {
      const graphic = { elements: [{ id: "label", type: "text", $action: "merge" }] };
      const start = buildSignature({ animation: false, graphic, series: [line([1])] });
      const dropped = buildSignature({ graphic, series: [line([1])] });
      expect(planUpdate(start, dropped)).toEqual({ notMerge: false });
      expect(dropped.owesReset).toBe(true);

      // Carried while $action stays in use.
      const still = buildSignature({ graphic, series: [line([2])] });
      expect(planUpdate(dropped, still)).toEqual({ notMerge: false });
      expect(still.owesReset).toBe(true);

      const plain = buildSignature({ series: [line([2])] });
      expect(planUpdate(still, plain)).toEqual({ notMerge: true });
      expect(plain.owesReset).toBe(false);
    });

    it("owes nothing when replaceMerge did the whole job", () => {
      const graphic = { elements: [{ id: "label", type: "text", $action: "merge" }] };
      const next = buildSignature({ graphic, series: [line([1])] });
      expect(planUpdate(buildSignature({ graphic, series: [line([1]), line([2])] }), next)).toEqual(
        { notMerge: false, replaceMerge: ["series"] },
      );
      expect(next.owesReset).toBe(false);
    });

    it("merges when $action meets a removal next to media rules: nothing else is safe", () => {
      const graphic = { elements: [{ id: "label", type: "text", $action: "merge" }] };
      const media = [{ option: { backgroundColor: "#fee" } }];
      expect(
        plan(
          { graphic, media, series: [line([1]), line([2])] },
          { graphic, media, series: [line([1])] },
        ),
      ).toEqual({ notMerge: false });
    });
  });

  describe("media rules and timeline options", () => {
    const media = [{ query: { minWidth: 200 }, option: { backgroundColor: "#fee" } }];

    it("merges while nothing was removed", () => {
      expect(
        plan({ media, series: [line([1])] }, { media, series: [line([2]), line([3])] }),
      ).toEqual({ notMerge: false });
    });

    it("resets instead of replacing: ECharts applies replaceMerge to every unit", () => {
      const prev = { series: [line([1]), line([2])] };
      const next = { series: [line([1])] };
      expect(plan({ ...prev, media }, { ...next, media })).toEqual({ notMerge: true });
      // Rules that are being added count as well.
      expect(plan(prev, { ...next, media })).toEqual({ notMerge: true });
      const options = [{ title: { text: "one" } }, { title: { text: "two" } }];
      const timeline = { data: ["one", "two"] };
      expect(plan({ ...prev, timeline, options }, { ...next, timeline, options })).toEqual({
        notMerge: true,
      });
    });

    it("resets when the rules are dropped", () => {
      expect(plan({ media, series: [line([1])] }, { series: [line([1])] })).toEqual({
        notMerge: true,
      });
    });

    it("resets when a rule's query changes, whatever the key order", () => {
      const rule = (query: unknown) => ({
        media: [{ query, option: { backgroundColor: "#fee" } }],
      });
      expect(plan(rule({ minWidth: 200 }), rule({ minWidth: 500 }))).toEqual({ notMerge: true });
      expect(plan(rule({ minWidth: 200 }), rule({ maxWidth: 200 }))).toEqual({ notMerge: true });
      expect(plan(rule({ minWidth: 200 }), rule(undefined))).toEqual({ notMerge: true });
      expect(
        plan(rule({ minWidth: 200, maxHeight: 9 }), rule({ maxHeight: 9, minWidth: 200 })),
      ).toEqual({ notMerge: false });
    });

    it("resets when the number of rules or of timeline options changes", () => {
      const rule = { query: { minWidth: 200 }, option: { backgroundColor: "#fee" } };
      const fallback = { option: { backgroundColor: "#eef" } };
      // Appending a rule changes which one applies; so does prepending.
      expect(plan({ media: [fallback] }, { media: [fallback, rule] })).toEqual({ notMerge: true });
      expect(plan({ media: [fallback] }, { media: [rule, fallback] })).toEqual({ notMerge: true });
      const timeline = { data: ["one", "two", "three"] };
      const one = { title: { text: "one" } };
      expect(
        plan({ timeline, options: [one, one] }, { timeline, options: [one, one, one] }),
      ).toEqual({ notMerge: true });
    });

    it("resets when the timeline's currentIndex changes, top-level or inside baseOption", () => {
      const options = [{ title: { text: "one" } }, { title: { text: "two" } }];
      const root = (currentIndex?: number) => ({
        timeline: { data: ["one", "two"], currentIndex },
        options,
        series: [line([1])],
      });
      expect(plan(root(0), root(1))).toEqual({ notMerge: true });
      // No currentIndex is the first option.
      expect(plan(root(), root(0))).toEqual({ notMerge: false });
      expect(plan(root(), root(1))).toEqual({ notMerge: true });

      const nested = (currentIndex: number) => ({
        baseOption: { timeline: { data: ["one", "two"], currentIndex }, series: [line([1])] },
        options,
      });
      expect(plan(nested(0), nested(1))).toEqual({ notMerge: true });
      expect(plan(nested(1), nested(1))).toEqual({ notMerge: false });
    });

    it("merges a data-only change while the units stay as they are", () => {
      const units = {
        timeline: { data: ["one", "two"], currentIndex: 1 },
        options: [{ title: { text: "one" } }, { title: { text: "two" } }],
        media: [{ query: { minWidth: 200 }, option: { backgroundColor: "#fee" } }],
      };
      expect(plan({ ...units, series: [line([1])] }, { ...units, series: [line([2, 3])] })).toEqual(
        { notMerge: false },
      );
    });

    it("merges a changed value inside a rule's option", () => {
      const rule = (backgroundColor: string) => ({
        media: [{ query: { minWidth: 200 }, option: { backgroundColor } }, "not a rule"],
      });
      expect(plan(rule("#fee"), rule("#eef"))).toEqual({ notMerge: false });
    });
  });

  describe("items that are not objects", () => {
    it("summarizes the holes of a sparse array instead of throwing", () => {
      // eslint-disable-next-line no-sparse-arrays -- the case under test
      const sparse = { series: [, { id: "b", type: "line" }] };
      expect(buildSignature(sparse).collections.series).toHaveLength(2);
      expect(plan({ series: [] }, sparse)).toEqual({ notMerge: false });
      expect(plan(sparse, sparse)).toEqual({ notMerge: false });
    });

    it("resets when a hole is filled: ECharts had closed it up", () => {
      const a = { id: "a", type: "line" };
      const b = { id: "b", type: "line" };
      // eslint-disable-next-line no-sparse-arrays -- the case under test
      expect(plan({ series: [, b] }, { series: [a, b] })).toEqual({ notMerge: true });
      expect(plan({ series: [null, line([2])] }, { series: [line([1]), line([2])] })).toEqual({
        notMerge: true,
      });
      // A hole that stays one changes nothing.
      expect(plan({ series: [null, b] }, { series: [null, b, a] })).toEqual({ notMerge: false });
    });

    it("leaves non-component arrays out of it", () => {
      const gradient = { type: "linear", colorStops: [] };
      expect(plan({ color: [gradient] }, { color: ["#f00"] })).toEqual({ notMerge: false });
      expect(plan({ color: ["#f00"] }, { color: [gradient] })).toEqual({ notMerge: false });
    });

    it("resets when an item turns into a hole or null: what follows would keep its old index", () => {
      const a = { id: "a", type: "line" };
      const b = { id: "b", type: "line" };
      // eslint-disable-next-line no-sparse-arrays -- the case under test
      expect(plan({ series: [a, b] }, { series: [, b] })).toEqual({ notMerge: true });
      const prev = { series: [line([1]), line([2])] };
      // eslint-disable-next-line no-sparse-arrays -- the case under test
      expect(plan(prev, { series: [, line([5])] })).toEqual({ notMerge: true });
      expect(plan(prev, { series: [line([1]), null] })).toEqual({ notMerge: true });
    });

    it("replaces, and owes the reset, when $action meets a new hole", () => {
      const graphic = { elements: [{ id: "label", type: "text", $action: "merge" }] };
      const b = { id: "b", type: "line" };
      const next = buildSignature({ graphic, series: [null, b] });
      expect(
        planUpdate(buildSignature({ graphic, series: [{ id: "a", type: "line" }, b] }), next),
      ).toEqual({ notMerge: false, replaceMerge: ["series"] });
      expect(next.owesReset).toBe(true);
    });
  });
});
