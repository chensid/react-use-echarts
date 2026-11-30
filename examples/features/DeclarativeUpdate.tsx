import React, { useMemo, useState } from "react";
import * as echarts from "echarts/core";
import { BarChart, LineChart } from "echarts/charts";
import {
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  TitleComponent,
  TooltipComponent,
} from "echarts/components";
import { EChart, type EChartsOption } from "react-use-echarts";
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

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const SERIES = {
  Revenue: [82, 93, 90, 104, 129, 133, 145, 151, 138, 126, 118, 140],
  Cost: [51, 58, 62, 60, 71, 79, 83, 88, 80, 74, 70, 77],
  Margin: [31, 35, 28, 44, 58, 54, 62, 63, 58, 52, 48, 63],
} as const;
type SeriesName = keyof typeof SERIES;
const NAMES = Object.keys(SERIES) as SeriesName[];

const DeclarativeUpdate: React.FC = () => {
  const { mode } = useTheme();
  const [visible, setVisible] = useState<readonly SeriesName[]>(NAMES);
  const [showTitle, setShowTitle] = useState(true);
  const [scale, setScale] = useState(1);

  // The option describes what should be on the chart, nothing else. Series and
  // components that are not listed here are removed from it — no `notMerge`,
  // no `replaceMerge`. The series carry no `id`, so they are matched by
  // position and replaced as a group; the zoom and the legend are left alone.
  const option = useMemo<EChartsOption>(
    () => ({
      backgroundColor: "transparent",
      ...(showTitle ? { title: { text: "Monthly figures" } } : null),
      tooltip: { trigger: "axis" },
      legend: { bottom: 0 },
      grid: { top: showTitle ? 50 : 20, bottom: 70, left: 45, right: 20 },
      xAxis: { type: "category", data: MONTHS },
      yAxis: { type: "value" },
      dataZoom: [{ type: "inside" }, { type: "slider", bottom: 28, height: 18 }],
      series: visible.map((name) => ({
        name,
        type: name === "Margin" ? "line" : "bar",
        data: SERIES[name].map((value) => Math.round(value * scale)),
      })),
    }),
    [visible, showTitle, scale],
  );

  const toggle = (name: SeriesName) =>
    setVisible((current) =>
      current.includes(name)
        ? current.filter((n) => n !== name)
        : NAMES.filter((n) => n === name || current.includes(n)),
    );

  return (
    <div>
      <div className="controls">
        {NAMES.map((name) => (
          <label key={name} className="note-box">
            <input type="checkbox" checked={visible.includes(name)} onChange={() => toggle(name)} />{" "}
            {name}
          </label>
        ))}
        <label className="note-box">
          <input type="checkbox" checked={showTitle} onChange={() => setShowTitle((v) => !v)} />{" "}
          title
        </label>
        <button type="button" className="btn" onClick={() => setScale((s) => (s === 1 ? 1.5 : 1))}>
          Change data
        </button>
      </div>
      <div className="note-box" style={{ margin: "10px 0" }}>
        Zoom in, then press “Change data”: nothing was removed, so the update is a plain merge and
        the zoom range stays. Unchecking a series or the title removes just that — the zoom range
        stays then, too.
      </div>
      <EChart option={option} theme={mode} style={{ height: "340px", width: "100%" }} />
    </div>
  );
};

export default DeclarativeUpdate;
