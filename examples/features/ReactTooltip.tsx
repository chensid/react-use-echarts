import React, { useMemo, useState } from "react";
import * as echarts from "echarts/core";
import { LineChart } from "echarts/charts";
import { GridComponent, TitleComponent, TooltipComponent } from "echarts/components";
import { EChart, type EChartsOption } from "react-use-echarts";
import { useChartTooltip } from "react-use-echarts/portal";
import { useTheme } from "../components/theme-context";

echarts.use([LineChart, GridComponent, TitleComponent, TooltipComponent]);

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

interface AxisItem {
  readonly seriesName?: string;
  readonly name: string;
  readonly value: unknown;
  readonly color?: unknown;
}

// An ordinary React component: it reads context (the app theme) and keeps its
// own state, although it is rendered inside the tooltip element ECharts owns.
function SalesTooltip({ items, unit }: { items: readonly AxisItem[]; unit: string }) {
  const { mode } = useTheme();
  const [showTotal, setShowTotal] = useState(true);
  const total = items.reduce((sum, item) => sum + Number(item.value), 0);

  return (
    <div style={{ minWidth: 150, fontSize: 13 }}>
      <strong>{items[0]?.name}</strong> <small>({mode} theme)</small>
      {items.map((item) => (
        <div key={item.seriesName} style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span style={{ width: 8, height: 8, borderRadius: 4, background: String(item.color) }} />
          <span style={{ flex: 1 }}>{item.seriesName}</span>
          <b>
            {String(item.value)}
            {unit}
          </b>
        </div>
      ))}
      {/* Above the row it toggles, so it stays under the pointer when the row
          goes away and the tooltip shrinks. */}
      <button type="button" style={{ marginTop: 6 }} onClick={() => setShowTotal((v) => !v)}>
        {showTotal ? "Hide" : "Show"} total
      </button>
      {showTotal ? (
        <div style={{ borderTop: "1px solid #8884", marginTop: 6, paddingTop: 4 }}>
          Total: {total}
          {unit}
        </div>
      ) : null}
    </div>
  );
}

const ReactTooltip: React.FC = () => {
  const { mode } = useTheme();
  const [unit, setUnit] = useState("k");

  // `render` may close over props and state: the latest one is always used.
  const tooltip = useChartTooltip((params) => (
    <SalesTooltip items={(Array.isArray(params) ? params : [params]) as AxisItem[]} unit={unit} />
  ));

  // `tooltip.formatter` never changes, so it is safe in a memoized option.
  const option = useMemo<EChartsOption>(
    () => ({
      backgroundColor: "transparent",
      title: { text: "Click the chart — the tooltip is rendered by React" },
      // Opened by a click, so it stays put while the pointer moves into it;
      // `enterable` lets the pointer reach the button inside.
      tooltip: {
        trigger: "axis",
        triggerOn: "click",
        enterable: true,
        formatter: tooltip.formatter,
      },
      xAxis: { type: "category", data: DAYS, boundaryGap: false },
      yAxis: { type: "value" },
      series: [
        { name: "Online", type: "line", smooth: true, data: [120, 132, 101, 134, 90, 230, 210] },
        { name: "Stores", type: "line", smooth: true, data: [220, 182, 191, 234, 290, 330, 310] },
      ],
    }),
    [tooltip.formatter],
  );

  return (
    <div>
      <div className="controls">
        <button
          type="button"
          className="btn"
          onClick={() => setUnit((u) => (u === "k" ? " units" : "k"))}
        >
          Unit: {unit.trim()}
        </button>
      </div>
      <EChart option={option} theme={mode} style={{ height: "340px", width: "100%" }} />
      {/* Outputs no DOM here; it is where the tooltip content is mounted from. */}
      {tooltip.portal}
    </div>
  );
};

export default ReactTooltip;
