---
"react-use-echarts": patch
---

Fix the development hint for unregistered ECharts modules, which never appeared with a development build of ECharts. The hint tells you to call `registerEchartsFull()` or `echarts.use([...])`, but it only recognized the `… is not a constructor` error of ECharts' production build. It now also recognizes the development one, `Renderer 'undefined' is not imported`. Production builds are unchanged.
