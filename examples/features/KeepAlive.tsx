import React, { Activity, useEffect, useState } from "react";
import * as echarts from "echarts/core";
import { BarChart, LineChart } from "echarts/charts";
import {
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  TitleComponent,
  TooltipComponent,
} from "echarts/components";
import { useEcharts, type EChartsOption } from "react-use-echarts";
import { useTheme } from "../components/theme-context";

echarts.use([
  BarChart,
  LineChart,
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  TitleComponent,
  TooltipComponent,
]);

const HOURS = Array.from({ length: 48 }, (_, i) => `${String(i % 24).padStart(2, "0")}:00`);
const wave = (seed: number) =>
  HOURS.map((_, i) => Math.round(60 + 30 * Math.sin((i + seed) / 4) + ((i * seed) % 11)));

const buildOption = (title: string, type: "line" | "bar", seed: number): EChartsOption => ({
  backgroundColor: "transparent",
  title: { text: title },
  tooltip: { trigger: "axis" },
  legend: { top: 28 },
  grid: { top: 70, bottom: 60, left: 45, right: 20 },
  xAxis: { type: "category", data: HOURS },
  yAxis: { type: "value" },
  dataZoom: [{ type: "inside" }, { type: "slider", bottom: 10, height: 20 }],
  series: [
    { name: "Requests", type, data: wave(seed) },
    { name: "Errors", type, data: wave(seed + 7).map((v) => Math.round(v / 6)) },
  ],
});

const TABS = [
  { id: "traffic", label: "Traffic", option: buildOption("Traffic", "line", 3) },
  { id: "latency", label: "Latency", option: buildOption("Latency", "bar", 5) },
] as const;

function Panel({ option, onInit }: { option: EChartsOption; onInit: () => void }) {
  const { mode } = useTheme();
  const { ref, instance } = useEcharts({ option, theme: mode });
  // `instance` is undefined while the panel is hidden and the same object once
  // it is shown again, so this runs when the effect reconnects, not on a new
  // chart. The counter below counts `echarts.init` calls instead.
  useEffect(() => {
    if (!instance) return;
    const id = instance.id;
    if (!seenInstances.has(id)) {
      seenInstances.add(id);
      onInit();
    }
  }, [instance, onInit]);
  return <div ref={ref} className="chart-container" />;
}
const seenInstances = new Set<string>();

const KeepAlive: React.FC = () => {
  const [active, setActive] = useState<(typeof TABS)[number]["id"]>("traffic");
  const [inits, setInits] = useState(0);
  const [countInit] = useState(() => () => setInits((n) => n + 1));

  return (
    <div>
      <div className="controls">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className="btn"
            style={
              tab.id === active
                ? {
                    fontWeight: 700,
                    background: "var(--c-surface-2)",
                    borderColor: "var(--c-text-2)",
                  }
                : undefined
            }
            onClick={() => setActive(tab.id)}
          >
            {tab.label}
          </button>
        ))}
        <span className="note-box">charts created: {inits}</span>
      </div>
      <div className="note-box" style={{ margin: "10px 0" }}>
        Zoom a chart or hide a series in its legend, switch tabs and come back: the hidden tab kept
        its ECharts instance, so the zoom range and legend selection are still there.
      </div>
      {TABS.map((tab) => (
        <Activity key={tab.id} mode={tab.id === active ? "visible" : "hidden"}>
          <Panel option={tab.option} onInit={countInit} />
        </Activity>
      ))}
    </div>
  );
};

export default KeepAlive;
