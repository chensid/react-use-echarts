/**
 * Browser smoke test: declarative updates the planner has to get right for
 * options ECharts applies in several passes (`media`, timeline `options`),
 * for graphic `$action`, and for arrays with holes.
 *
 * The reference is always a fresh chart given the new option: an update must
 * end up showing the same thing. Smoke-level: compares what `getOption()`
 * reports (live series, background), not pixels.
 */
import { describe, it, expect, vi } from "vite-plus/test";
import { render, waitFor } from "@testing-library/react";
import * as echarts from "echarts/core";
import { PieChart } from "echarts/charts";
import { GraphicComponent, TimelineComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { useEcharts } from "../../hooks/use-echarts";
import type { EChartsOption } from "echarts";
import type { UseEchartsReturn } from "../../types";

echarts.use([PieChart, GraphicComponent, TimelineComponent, CanvasRenderer]);

type ChartRef = { current: UseEchartsReturn | null };
type Model = { series?: Array<{ id?: string; data?: unknown } | null>; backgroundColor?: string };

const SIZE = { width: "400px", height: "300px" };

function Chart({
  chartRef,
  option,
  onError,
}: {
  chartRef: ChartRef;
  option: EChartsOption;
  onError: (error: unknown) => void;
}) {
  const chart = useEcharts({ option, onError });
  chartRef.current = chart;
  return <div ref={chart.ref} style={SIZE} />;
}

/**
 * What the chart holds: every series at the index ECharts has it — the index
 * `seriesIndex` addresses — and the background. Only holes at the end are
 * dropped (replaceMerge leaves them; they shift nothing).
 */
function summarize(instance: echarts.ECharts) {
  const model = instance.getOption() as Model;
  const series = [...(model.series ?? [])];
  while (series.length && series.at(-1) == null) series.pop();
  return {
    series: series.map((item) => item && { id: item.id, data: item.data }),
    backgroundColor: model.backgroundColor,
  };
}

/** The same summary for a new chart that is given `option` first. */
function fresh(option: EChartsOption) {
  const element = document.createElement("div");
  Object.assign(element.style, SIZE);
  document.body.appendChild(element);
  const instance = echarts.init(element);
  try {
    instance.setOption(option);
    return summarize(instance);
  } finally {
    instance.dispose();
    element.remove();
  }
}

async function mount(option: EChartsOption) {
  const chartRef: ChartRef = { current: null };
  const onError = vi.fn();
  const view = render(<Chart chartRef={chartRef} option={option} onError={onError} />);
  await waitFor(() => expect(chartRef.current?.instance).toBeDefined());
  const instance = chartRef.current!.instance!;
  /** Apply `next` declaratively and wait until the chart matches a fresh one. */
  const update = async (next: EChartsOption) => {
    view.rerender(<Chart chartRef={chartRef} option={next} onError={onError} />);
    const expected = fresh(next);
    await waitFor(() => expect(summarize(instance)).toEqual(expected));
    expect(onError).not.toHaveBeenCalled();
    return expected;
  };
  /** Apply `next` without comparing: for steps that are allowed to differ from a fresh chart. */
  const apply = (next: EChartsOption) =>
    view.rerender(<Chart chartRef={chartRef} option={next} onError={onError} />);
  return { instance, update, apply, ...view };
}

const pie = (id: string | undefined, value: number) => ({
  ...(id === undefined ? null : { id }),
  type: "pie" as const,
  data: [{ name: "x", value }],
});

describe("declarative updates of compound options in real browser", () => {
  it("removes one series, not all of them, when a matching media rule has no series", async () => {
    const media = [{ option: { backgroundColor: "#fee" } }];
    const { update, unmount } = await mount({
      series: [pie(undefined, 1), pie(undefined, 2)],
      media,
    });

    const expected = await update({ series: [pie(undefined, 1)], media });

    expect(expected.series).toHaveLength(1);
    unmount();
  });

  it("removes one series, not all of them, under timeline options", async () => {
    const timeline = { data: ["one", "two"], show: false };
    const options = [{ backgroundColor: "#fee" }, { backgroundColor: "#eef" }];
    const { update, unmount } = await mount({
      timeline,
      options,
      series: [pie(undefined, 1), pie(undefined, 2)],
    });

    const expected = await update({ timeline, options, series: [pie(undefined, 1)] });

    expect(expected.series).toHaveLength(1);
    unmount();
  });

  it("removes a series after the media rules themselves were dropped", async () => {
    const media = [{ option: { backgroundColor: "#fee" } }];
    const { update, unmount } = await mount({
      series: [pie(undefined, 1), pie(undefined, 2)],
      media,
    });

    await update({ series: [pie(undefined, 1), pie(undefined, 2)] });
    const expected = await update({ series: [pie(undefined, 1)] });

    expect(expected.series).toHaveLength(1);
    unmount();
  });

  it("drops a media rule's styling when its query no longer matches", async () => {
    const rule = (minWidth: number) => [
      { query: { minWidth }, option: { backgroundColor: "#f00" } },
    ];
    const { instance, update, unmount } = await mount({
      series: [pie(undefined, 1)],
      media: rule(200),
    });
    expect(summarize(instance).backgroundColor).toBe("#f00");

    const expected = await update({ series: [pie(undefined, 1)], media: rule(500) });

    expect(expected.backgroundColor).not.toBe("#f00");
    unmount();
  });

  it("removes an id'd series from the middle while a graphic element uses $action", async () => {
    const graphic = (text: string) => ({
      elements: [
        { id: "label", type: "text" as const, $action: "merge" as const, style: { text } },
      ],
    });
    const { instance, apply, update, unmount } = await mount({
      graphic: graphic("three"),
      series: [pie("a", 1), pie("b", 2), pie("c", 3)],
    });

    // The chart cannot be rebuilt under $action, and replaceMerge keeps an
    // id'd series at its index: `b` is gone, with a gap where it was.
    apply({ graphic: graphic("two"), series: [pie("a", 1), pie("c", 3)] });
    await waitFor(() =>
      expect(summarize(instance).series.map((item) => item?.id)).toEqual(["a", undefined, "c"]),
    );

    // The first option without $action closes it.
    const expected = await update({ series: [pie("a", 1), pie("c", 3)] });
    expect(expected.series.map((item) => item?.id)).toEqual(["a", "c"]);
    unmount();
  });

  it("applies an option whose series array has a hole", async () => {
    const { update, unmount } = await mount({ series: [pie(undefined, 1), pie(undefined, 2)] });
    // eslint-disable-next-line no-sparse-arrays -- the case under test
    const sparse = [, pie(undefined, 5)] as EChartsOption["series"];

    const expected = await update({ series: sparse });

    expect(expected.series.at(-1)!.data).toEqual([{ name: "x", value: 5 }]);
    unmount();
  });

  describe("which option unit applies", () => {
    // Each timeline option adds a series of its own next to the shared one.
    const timeline = (currentIndex: number) => ({
      data: ["one", "two"],
      show: false,
      currentIndex,
    });
    const options = [{ series: [pie("left", 2)] }, { series: [pie("right", 3)] }];

    it("shows only the selected timeline option after currentIndex changes", async () => {
      const { update, unmount } = await mount({
        timeline: timeline(0),
        options,
        series: [pie("base", 1)],
      });

      const expected = await update({ timeline: timeline(1), options, series: [pie("base", 1)] });

      expect(expected.series.map((item) => item?.id)).toEqual(["base", "right"]);
      unmount();
    });

    it("does the same for a timeline declared inside baseOption", async () => {
      const compound = (currentIndex: number): EChartsOption => ({
        baseOption: { timeline: timeline(currentIndex), series: [pie("base", 1)] },
        options,
      });
      const { update, unmount } = await mount(compound(0));

      const expected = await update(compound(1));

      expect(expected.series.map((item) => item?.id)).toEqual(["base", "right"]);
      unmount();
    });

    it("drops the default media rule's series when a matching rule is added", async () => {
      const fallback = { option: { series: [pie("fallback", 1)] } };
      const matching = { query: { minWidth: 200 }, option: { series: [pie("matched", 2)] } };
      const { update, unmount } = await mount({ media: [fallback] });

      const expected = await update({ media: [matching, fallback] });

      expect(expected.series.map((item) => item?.id)).toEqual(["matched"]);
      unmount();
    });

    it("adds a rule after the default one", async () => {
      const fallback = { option: { series: [pie("fallback", 1)] } };
      const matching = { query: { minWidth: 200 }, option: { series: [pie("matched", 2)] } };
      const { update, unmount } = await mount({ media: [fallback] });

      const expected = await update({ media: [fallback, matching] });

      expect(expected.series.map((item) => item?.id)).toEqual(["matched"]);
      unmount();
    });

    // A timeline the user (or an action) moves is state the option does not
    // see. An option that sets `currentIndex` controls it, so the app mirrors
    // `timelinechanged` into the option — like any controlled value.
    it("stays right when the app mirrors a moved timeline into the option", async () => {
      const { instance, update, unmount } = await mount({
        timeline: timeline(0),
        options,
        series: [pie("base", 1)],
      });
      instance.dispatchAction({ type: "timelineChange", currentIndex: 1 });

      const expected = await update({ timeline: timeline(1), options, series: [pie("base", 9)] });

      expect(expected.series.map((item) => item?.id)).toEqual(["base", "right"]);
      unmount();
    });
  });

  describe("making a hole in a component array", () => {
    const selectable = (id: string | undefined, value: number) => ({
      ...pie(id, value),
      selectedMode: "single" as const,
    });
    const selected = (instance: echarts.ECharts) =>
      (
        instance.getOption() as { series: Array<{ id?: string; selectedMap?: unknown } | null> }
      ).series
        .filter((item) => item != null)
        .map((item) => [item.id, item.selectedMap]);

    it.each([
      ["id'd series", "a", "b"],
      ["anonymous series", undefined, undefined],
    ])(
      "keeps seriesIndex pointing where a fresh chart has it: %s",
      async (_name, first, second) => {
        const a = selectable(first, 1);
        const b = selectable(second, 2);
        // eslint-disable-next-line no-sparse-arrays -- the case under test
        const sparse = [, b] as EChartsOption["series"];
        const { instance, update, unmount } = await mount({ series: [a, b] });

        const expected = await update({ series: sparse });
        expect(expected.series).toHaveLength(1);
        instance.dispatchAction({ type: "select", seriesIndex: 0, dataIndex: 0 });

        const element = document.createElement("div");
        Object.assign(element.style, SIZE);
        document.body.appendChild(element);
        const reference = echarts.init(element);
        reference.setOption({ series: sparse });
        reference.dispatchAction({ type: "select", seriesIndex: 0, dataIndex: 0 });
        const wanted = selected(reference);
        reference.dispose();
        element.remove();
        expect(wanted[0]![1]).toBeDefined();
        expect(selected(instance)).toEqual(wanted);
        unmount();
      },
    );

    it("drops a series that became a hole at the end", async () => {
      const { update, unmount } = await mount({ series: [pie("a", 1), pie("b", 2)] });

      const expected = await update({ series: [pie("a", 1), null] as EChartsOption["series"] });

      expect(expected.series.map((item) => item?.id)).toEqual(["a"]);
      unmount();
    });
  });

  describe("filling a hole in a component array", () => {
    /** `items` with a hole at `index`, as a sparse array literal would have. */
    const withHole = (index: number, items: unknown[]) => {
      const sparse: unknown[] = [];
      items.forEach((item, position) => {
        if (position !== index) sparse[position] = item;
      });
      sparse.length = items.length;
      return sparse as EChartsOption["series"];
    };
    const ids = [pie("a", 1), pie("b", 2), pie("c", 3)];
    const anonymous = [pie(undefined, 1), pie(undefined, 2)];

    it.each<[string, EChartsOption["series"], EChartsOption["series"]]>([
      ["an id'd series in front", withHole(0, ids.slice(0, 2)), ids.slice(0, 2)],
      ["an anonymous series in front", withHole(0, anonymous), anonymous],
      ["an id'd series in the middle", withHole(1, ids), ids],
    ])("keeps the array's order: %s", async (_name, before, after) => {
      const { update, unmount } = await mount({ series: before });

      const expected = await update({ series: after });

      expect(expected.series).toHaveLength((after as unknown[]).length);
      unmount();
    });
  });

  it("removes what an $action update could not, once the option stops using $action", async () => {
    const graphic = {
      elements: [{ id: "label", type: "text" as const, $action: "merge" as const }],
    };
    const { instance, apply, update, unmount } = await mount({
      backgroundColor: "#f00",
      graphic,
      series: [pie("a", 1)],
    });
    // Removing a top-level setting needs a rebuild, which $action rules out.
    apply({ graphic, series: [pie("a", 1)] });
    expect(summarize(instance).backgroundColor).toBe("#f00");

    const expected = await update({ series: [pie("a", 1)] });

    expect(expected.backgroundColor).not.toBe("#f00");
    unmount();
  });

  describe("a graphic element dropped while $action was in use", () => {
    const elementIds = (instance: echarts.ECharts) =>
      (
        instance.getOption() as { graphic?: Array<{ elements?: Array<{ id: string }> }> }
      ).graphic?.[0]?.elements?.map((item) => item.id);
    const text = (id: string) => ({ id, type: "text" as const, style: { text: id } });
    const acting = (id: string) => ({ ...text(id), $action: "merge" as const });
    const series = [pie("s", 1)];

    it.each([
      ["the acting element stays, without $action", [text("a")]],
      ["the acting element goes too", [text("c")]],
      ["no graphic is left", undefined],
    ])("is removed once $action is: %s", async (_name, last) => {
      const { instance, apply, unmount } = await mount({
        graphic: { elements: [acting("a"), text("b"), text("c")] },
        series,
      });
      // Still under $action: the graphic tree is not replaced, so `b` stays for now.
      apply({ graphic: { elements: [acting("a"), text("c")] }, series });
      expect(elementIds(instance)).toContain("b");

      apply(last ? { graphic: { elements: last }, series } : { series });

      expect(elementIds(instance)).toEqual(last?.map((item) => item.id));
      unmount();
    });
  });
});
