import React, { useState } from "react";
import * as echarts from "echarts/core";
import { ScatterChart } from "echarts/charts";
import { GridComponent, TitleComponent, TooltipComponent } from "echarts/components";
import { useEcharts, type EChartsOption } from "react-use-echarts";
import { useTheme } from "../components/theme-context";
import type { ECElementEvent } from "echarts";

echarts.use([ScatterChart, GridComponent, TitleComponent, TooltipComponent]);

const option: EChartsOption = {
  backgroundColor: "transparent",
  title: { text: "Click or Hover on Points — or Click the Blank Area" },
  tooltip: { trigger: "item" },
  xAxis: { type: "value", name: "Height (cm)" },
  yAxis: { type: "value", name: "Weight (kg)" },
  series: [
    {
      type: "scatter",
      symbolSize: 14,
      data: [
        [168, 65],
        [170, 70],
        [172, 68],
        [175, 80],
        [178, 75],
        [180, 82],
        [182, 78],
        [165, 58],
        [173, 72],
        [177, 76],
      ],
    },
  ],
};

const describePointEvent = (name: string, params: ECElementEvent): string => {
  // The typed onEvents map infers `params` as ECElementEvent at the call
  // sites below; only `value` needs narrowing, to a number tuple.
  const [x = 0, y = 0] = params.value as number[];
  return `${name}: [${x}, ${y}]`;
};

const EventChart: React.FC = () => {
  const { mode } = useTheme();
  const [lastEvent, setLastEvent] = useState<string>("(click on chart)");

  // Inline handlers need no memoization: each event name is bound once to a
  // proxy that calls the handler from the latest render.
  const { ref } = useEcharts({
    option,
    theme: mode,
    onEvents: {
      click: (params) => setLastEvent(describePointEvent("click", params)),
      mouseover: {
        handler: (params) => setLastEvent(describePointEvent("mouseover", params)),
        query: "series",
      },
      // ECharts' own `click` only fires on chart elements. A `zr:` prefix
      // listens on the zrender instance, which also sees the blank canvas.
      "zr:click": (event) => {
        if (!event.target) setLastEvent(`blank area: (${event.offsetX}, ${event.offsetY})`);
      },
    },
  });

  return (
    <div>
      <div className="note-box" style={{ marginBottom: 10 }}>
        Last event: {lastEvent}
      </div>
      <div ref={ref} className="chart-container" />
    </div>
  );
};

export default EventChart;
