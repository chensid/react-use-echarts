/**
 * Browser smoke test: React content in the real ECharts tooltip.
 * Only real ECharts shows that the node returned by the formatter is the one
 * placed in the tooltip, and that React's portal keeps it up to date there.
 *
 * Smoke-level: shows the tooltip through `showTip` and reads its DOM.
 */
import { describe, it, expect } from "vite-plus/test";
import { render, waitFor } from "@testing-library/react";
import { createContext, use, useMemo } from "react";
import * as echarts from "echarts/core";
import { BarChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { useEcharts } from "../../hooks/use-echarts";
import { useChartTooltip } from "../../portal";
import type { EChartsOption } from "echarts";
import type { UseEchartsReturn } from "../../types";

echarts.use([BarChart, GridComponent, TooltipComponent, CanvasRenderer]);

const Unit = createContext("");

function TooltipContent({ name, value }: { name: string; value: number }) {
  const unit = use(Unit);
  return (
    <strong data-testid="tip">
      {name}: {value}
      {unit}
    </strong>
  );
}

function Chart({ chartRef }: { chartRef: { current: UseEchartsReturn | null } }) {
  const tooltip = useChartTooltip<{ name: string; value: number }>((params) => (
    <TooltipContent name={params.name} value={params.value} />
  ));
  const option = useMemo<EChartsOption>(
    () => ({
      animation: false,
      tooltip: { trigger: "item", formatter: tooltip.formatter },
      xAxis: { type: "category", data: ["a", "b", "c"] },
      yAxis: { type: "value" },
      series: [{ type: "bar", data: [10, 20, 30] }],
    }),
    [tooltip.formatter],
  );
  const chart = useEcharts({ option });
  chartRef.current = chart;
  return (
    <>
      <div ref={chart.ref} data-testid="chart" style={{ width: "400px", height: "300px" }} />
      {tooltip.portal}
    </>
  );
}

describe("React tooltip in real browser", () => {
  it("renders React content, with context, inside the ECharts tooltip", async () => {
    const chartRef: { current: UseEchartsReturn | null } = { current: null };
    const { getByTestId, unmount } = render(
      <Unit value=" kg">
        <Chart chartRef={chartRef} />
      </Unit>,
    );
    await waitFor(() => expect(chartRef.current?.instance).toBeDefined());
    const chart = chartRef.current!;

    chart.dispatchAction({ type: "showTip", seriesIndex: 0, dataIndex: 1 });
    await waitFor(() => expect(getByTestId("tip").textContent).toBe("b: 20 kg"));
    // It sits in the tooltip element ECharts created inside the chart container.
    expect(getByTestId("chart").contains(getByTestId("tip"))).toBe(true);

    chart.dispatchAction({ type: "showTip", seriesIndex: 0, dataIndex: 2 });
    await waitFor(() => expect(getByTestId("tip").textContent).toBe("c: 30 kg"));

    unmount();
  });
});
