---
"react-use-echarts": patch
---

Export `./package.json`. `import pkg from "react-use-echarts/package.json" with { type: "json" }` and `require.resolve("react-use-echarts/package.json")` now work; before, both failed with `ERR_PACKAGE_PATH_NOT_EXPORTED` because the `exports` map did not list the file. Nothing else in the package changes.
