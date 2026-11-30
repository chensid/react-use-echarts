import React, { useState, useMemo } from "react";
import * as echarts from "echarts/core";
import { BarChart, LineChart } from "echarts/charts";
import { GridComponent, TitleComponent, TooltipComponent } from "echarts/components";
import { useEcharts, type EChartsOption } from "react-use-echarts";

echarts.use([BarChart, LineChart, GridComponent, TitleComponent, TooltipComponent]);

// "dark" ships with ECharts 6 and "light" is its default theme, so neither needs
// registration. "macarons" must be registered once at app entry:
// `registerBuiltinThemes()` from "react-use-echarts/themes/registry".
// "auto" follows the system color scheme (prefers-color-scheme), live.
const THEMES = ["light", "dark", "macarons", "custom", "auto"] as const;

const ThemeSwitcher: React.FC = () => {
  const [themeIndex, setThemeIndex] = useState(0);

  const customTheme = useMemo(
    () => ({
      color: ["#fc8452", "#9a60b4", "#ea7ccc", "#73c0de"],
    }),
    [],
  );

  const currentTheme = THEMES[themeIndex];
  const theme = currentTheme === "custom" ? customTheme : currentTheme;

  const option: EChartsOption = {
    // Preview each theme on its own background, not this page's: "dark" ships one,
    // while the light themes are transparent and designed for a white page.
    backgroundColor: currentTheme === "dark" || currentTheme === "auto" ? undefined : "#ffffff",
    title: { text: `Theme: ${currentTheme}` },
    tooltip: { trigger: "axis" },
    xAxis: { type: "category", data: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] },
    yAxis: { type: "value" },
    series: [
      { name: "Sales", type: "bar", data: [120, 200, 150, 80, 70, 110, 130] },
      { name: "Revenue", type: "line", data: [90, 160, 120, 60, 50, 80, 100] },
    ],
  };

  // A theme change switches the live instance: the chart is not disposed and
  // re-created, and `instance` keeps its identity.
  const { ref } = useEcharts({ option, theme });

  return (
    <div>
      <div className="controls">
        {THEMES.map((t, i) => (
          <button
            key={t}
            onClick={() => setThemeIndex(i)}
            className="btn"
            style={
              i === themeIndex
                ? {
                    fontWeight: 700,
                    background: "var(--c-surface-2)",
                    borderColor: "var(--c-text-2)",
                  }
                : undefined
            }
          >
            {t}
          </button>
        ))}
      </div>
      <div ref={ref} className="chart-container" />
    </div>
  );
};

export default ThemeSwitcher;
