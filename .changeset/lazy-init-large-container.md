---
"react-use-echarts": patch
---

Fix `lazyInit` never initializing a chart whose container is much larger than the part of it that can be visible. The default `threshold` was `0.1`, i.e. "10% of the container is visible" — a share that a container more than about ten times the viewport (a tall heatmap, or a wide chart inside a horizontally scrolling box) never reaches, so the chart stayed blank. The default is now `0`, the `IntersectionObserver` default: the chart initializes as soon as any part of its container comes within the `rootMargin` (still `"50px"`) of the viewport. Charts therefore initialize slightly earlier than before; pass `lazyInit: { threshold: 0.1 }` (also on `useLazyInit` and `<EChartsProvider>`) for the previous behavior.
