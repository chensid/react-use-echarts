import React, { useMemo, useState } from "react";
import * as echarts from "echarts/core";
import { PieChart } from "echarts/charts";
import { LegendComponent, TitleComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import type { EChartsOption } from "react-use-echarts";
import { EChartStatic, renderChartToSVGString } from "react-use-echarts/server";
import { useTheme } from "../components/theme-context";

// Server rendering uses ECharts' SVG mode, so the SVG renderer has to be
// registered wherever this runs — on a server, in the server's module graph.
echarts.use([PieChart, LegendComponent, TitleComponent, SVGRenderer]);

const SIZE = { width: 560, height: 320 };

const StaticSvg: React.FC = () => {
  const { mode } = useTheme();
  const [donut, setDonut] = useState(true);

  const option = useMemo<EChartsOption>(
    () => ({
      backgroundColor: "transparent",
      title: { text: "Static SVG — no chart instance on this page" },
      legend: { bottom: 0 },
      series: [
        {
          type: "pie",
          radius: donut ? ["40%", "65%"] : "65%",
          // A static chart has no entry animation to wait for.
          animation: false,
          data: [
            { name: "Search", value: 1048 },
            { name: "Direct", value: 735 },
            { name: "Email", value: 580 },
            { name: "Ads", value: 484 },
          ],
        },
      ],
    }),
    [donut],
  );

  // The same function serves route handlers, e-mails and build scripts.
  const bytes = useMemo(
    () => renderChartToSVGString(option, { ...SIZE, theme: mode }).length,
    [option, mode],
  );

  return (
    <div>
      <div className="controls">
        <button type="button" className="btn" onClick={() => setDonut((v) => !v)}>
          {donut ? "Pie" : "Donut"}
        </button>
        <span className="note-box">{(bytes / 1024).toFixed(1)} KB of SVG markup</span>
      </div>
      <div className="note-box" style={{ margin: "10px 0" }}>
        <code>EChartStatic</code> renders the option to SVG markup and keeps no ECharts instance. It
        has no <code>"use client"</code> directive and no hooks, so in an RSC framework it runs in a
        Server Component and ships no JavaScript; here it simply runs in the browser.
      </div>
      {/* `style` overrides the fixed size; the viewBox keeps the aspect ratio. */}
      <EChartStatic
        option={option}
        {...SIZE}
        theme={mode}
        role="img"
        aria-label="Traffic sources"
        style={{ width: "100%", maxWidth: SIZE.width, height: "auto" }}
      />
    </div>
  );
};

export default StaticSvg;
