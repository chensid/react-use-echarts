/** A chart with a bar series: enough to tell a drawn chart from an empty container. */
export const barOption = {
  animation: false,
  xAxis: { type: "category" as const, data: ["a", "b", "c"] },
  yAxis: { type: "value" as const },
  series: [{ type: "bar" as const, data: [1, 2, 3] }],
};

/** A zoomable line chart: the zoom range is the state a kept instance still has. */
export const zoomOption = {
  animation: false,
  xAxis: { type: "category" as const, data: ["a", "b", "c", "d", "e"] },
  yAxis: { type: "value" as const },
  dataZoom: [{ type: "inside" as const }],
  series: [{ type: "line" as const, data: [1, 2, 3, 4, 5] }],
};
