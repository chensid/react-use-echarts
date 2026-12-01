---
"react-use-echarts": patch
---

Fix auto-resize cutting the entry animation short. A `ResizeObserver` reports once right after it starts observing, and the hook answered that report with `instance.resize()`, which ECharts runs with animations off — so with the default `autoResize` a chart jumped to its final state a few frames after it was created. The chart is now resized only when its size really changed: zrender measures the container first, and an unchanged width and height does nothing. The same applies when a background tab returns to the foreground, so `autoResize.onResize` is no longer called for a resync that found the size unchanged.
