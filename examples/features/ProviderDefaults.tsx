import React, { useState } from "react";
import * as echarts from "echarts/core";
import { BarChart, LineChart } from "echarts/charts";
import { GridComponent, TitleComponent, TooltipComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import { EChart, EChartsProvider, type EChartsOption } from "react-use-echarts";

echarts.use([BarChart, LineChart, GridComponent, TitleComponent, TooltipComponent, SVGRenderer]);

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const chart = (title: string, type: "bar" | "line", data: number[]): EChartsOption => ({
  title: { text: title },
  tooltip: { trigger: "axis" },
  grid: { top: 50, bottom: 30, left: 40, right: 16 },
  xAxis: { type: "category", data: DAYS },
  yAxis: { type: "value" },
  series: [{ type, data }],
});

const ORDERS = chart("Orders", "bar", [120, 200, 150, 80, 70, 110, 130]);
const VISITS = chart("Visits", "line", [820, 932, 901, 934, 1290, 1330, 1320]);
const REFUNDS = chart("Refunds", "line", [12, 9, 14, 7, 11, 5, 8]);

const THEMES = ["auto", "light", "dark", "macarons"] as const;
const CHART_STYLE = { height: "280px", width: "100%" };

const ProviderDefaults: React.FC = () => {
  const [theme, setTheme] = useState<(typeof THEMES)[number]>("auto");
  const [loading, setLoading] = useState(false);

  return (
    <div>
      <div className="controls">
        {THEMES.map((name) => (
          <button
            key={name}
            type="button"
            className="btn"
            style={
              name === theme
                ? {
                    fontWeight: 700,
                    background: "var(--c-surface-2)",
                    borderColor: "var(--c-text-2)",
                  }
                : undefined
            }
            onClick={() => setTheme(name)}
          >
            {name}
          </button>
        ))}
        <button type="button" className="btn" onClick={() => setLoading((v) => !v)}>
          {loading ? "Hide" : "Show"} loading
        </button>
      </div>
      <div className="note-box" style={{ margin: "10px 0" }}>
        One provider sets the theme, the SVG renderer, the loading style and a throttled resize for
        all three charts. <code>"auto"</code> follows the system color scheme; the last chart
        overrides the renderer and adds its own loading text.
      </div>
      {/* Stated once for the subtree. A chart's own prop wins; `loadingOption` is merged. */}
      <EChartsProvider
        theme={theme}
        renderer="svg"
        autoResize={{ throttle: 150 }}
        loadingOption={{ text: "Loading…", maskColor: "rgba(128, 128, 128, 0.25)" }}
        onError={(error) => console.warn("chart error", error)}
      >
        <div
          style={{
            display: "grid",
            gap: 12,
            gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
          }}
        >
          <EChart option={ORDERS} showLoading={loading} style={CHART_STYLE} />
          <EChart option={VISITS} showLoading={loading} style={CHART_STYLE} />
          <EChart
            option={REFUNDS}
            showLoading={loading}
            renderer="canvas"
            loadingOption={{ text: "Fetching refunds…" }}
            style={CHART_STYLE}
          />
        </div>
      </EChartsProvider>
    </div>
  );
};

export default ProviderDefaults;
