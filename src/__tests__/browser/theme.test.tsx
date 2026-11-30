/**
 * Browser smoke test: theme resolution against real ECharts.
 * The unit project mocks `echarts.init`, so only a real instance shows that a
 * custom theme object passed through unregistered is applied, and that the
 * "light" / "dark" built-ins resolve without `registerBuiltinThemes()`.
 *
 * Smoke-level: compares the resolved `backgroundColor` in `getOption()`.
 */
import { describe, it, expect, vi } from "vite-plus/test";
import { render, waitFor } from "@testing-library/react";
import { useState } from "react";
import * as echarts from "echarts/core";
import { LineChart } from "echarts/charts";
import { GridComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { useEcharts } from "../../hooks/use-echarts";
import type { UseEchartsOptions, UseEchartsReturn } from "../../types";

echarts.use([LineChart, GridComponent, CanvasRenderer]);

const option: UseEchartsOptions["option"] = {
  xAxis: { type: "category", data: ["a", "b", "c"] },
  yAxis: { type: "value" },
  series: [{ type: "line", data: [1, 2, 3] }],
};

function ThemedChart({
  chartRef,
  theme,
}: {
  chartRef: { current: UseEchartsReturn | null };
  theme: UseEchartsOptions["theme"];
}) {
  const chart = useEcharts({ option, theme });
  chartRef.current = chart;
  return <div ref={chart.ref} style={{ width: "300px", height: "200px" }} />;
}

async function backgroundFor(theme: UseEchartsOptions["theme"]): Promise<unknown> {
  const chartRef: { current: UseEchartsReturn | null } = { current: null };
  const { unmount } = render(<ThemedChart chartRef={chartRef} theme={theme} />);
  await waitFor(() => expect(chartRef.current?.instance).toBeDefined());
  const background = chartRef.current!.instance!.getOption().backgroundColor;
  unmount();
  return background;
}

describe("theme resolution in real browser", () => {
  it("applies an unregistered custom theme object", async () => {
    expect(await backgroundFor({ backgroundColor: "#123456" })).toBe("#123456");
  });

  it("resolves light to the default theme and dark to ECharts' own dark theme", async () => {
    const defaultBackground = await backgroundFor(undefined);
    expect(await backgroundFor("light")).toEqual(defaultBackground);
    expect(await backgroundFor("dark")).not.toEqual(defaultBackground);
  });
});

function LiveChart({
  chartRef,
  theme,
  data,
}: {
  chartRef: { current: UseEchartsReturn | null };
  theme: UseEchartsOptions["theme"];
  data: number[];
}) {
  // A new option object only when the data changes.
  const [cache] = useState(() => new Map<number[], UseEchartsOptions["option"]>());
  if (!cache.has(data)) cache.set(data, { ...option, series: [{ type: "line", data }] });
  const chart = useEcharts({ option: cache.get(data)!, theme });
  chartRef.current = chart;
  return <div ref={chart.ref} style={{ width: "300px", height: "200px" }} />;
}

describe("live theme switch in real browser", () => {
  it("keeps the instance and shows the current data in the new theme", async () => {
    const chartRef: { current: UseEchartsReturn | null } = { current: null };
    const first = [1, 2, 3];
    const second = [4, 5, 6];
    const third = [7, 8, 9];
    const ui = (theme: UseEchartsOptions["theme"], data: number[]) => (
      <LiveChart chartRef={chartRef} theme={theme} data={data} />
    );
    const { rerender, unmount } = render(ui(undefined, first));
    await waitFor(() => expect(chartRef.current?.instance).toBeDefined());
    const instance = chartRef.current!.instance!;
    const read = () =>
      instance.getOption() as { backgroundColor: unknown; series: Array<{ data: number[] }> };
    const defaultBackground = read().backgroundColor;

    // Two merges: ECharts' own option backup still holds the first data.
    rerender(ui(undefined, second));
    rerender(ui(undefined, third));
    await waitFor(() => expect(read().series[0]!.data).toEqual(third));

    rerender(ui("dark", third));
    expect(chartRef.current!.instance).toBe(instance);
    expect(instance.isDisposed()).toBeFalsy();
    expect(read().backgroundColor).not.toEqual(defaultBackground);
    expect(read().series).toHaveLength(1);
    expect(read().series[0]!.data).toEqual(third);

    rerender(ui({ backgroundColor: "#123456" }, third));
    expect(read().backgroundColor).toBe("#123456");

    rerender(ui("light", third));
    expect(read().backgroundColor).toEqual(defaultBackground);
    expect(read().series[0]!.data).toEqual(third);
    expect(chartRef.current!.instance).toBe(instance);

    unmount();
  });

  it("falls back to the default theme for a name ECharts does not know", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const chartRef: { current: UseEchartsReturn | null } = { current: null };
    const data = [1, 2, 3];
    const { rerender, unmount } = render(
      <LiveChart chartRef={chartRef} theme={undefined} data={data} />,
    );
    await waitFor(() => expect(chartRef.current?.instance).toBeDefined());
    const instance = chartRef.current!.instance!;
    const background = () => (instance.getOption() as { backgroundColor: unknown }).backgroundColor;
    const defaultBackground = background();

    rerender(<LiveChart chartRef={chartRef} theme="dark" data={data} />);
    expect(background()).not.toEqual(defaultBackground);

    // Same result as initializing with that name: the default theme.
    rerender(<LiveChart chartRef={chartRef} theme="never-registered" data={data} />);
    expect(background()).toEqual(defaultBackground);

    unmount();
    warnSpy.mockRestore();
  });
});
