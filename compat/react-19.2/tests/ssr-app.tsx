import { useState, type Ref } from "react";
import { EChart, type EChartHandle } from "react-use-echarts";
import { barOption as option } from "./options";

const ssr = { width: 400, height: 300 };
const box = { width: 400, height: 300 };

export interface SsrAppHandles {
  svg: Ref<EChartHandle>;
  lazy: Ref<EChartHandle>;
  /** Receives a function that re-renders the whole app. */
  onReady?: (rerender: () => void) => void;
}

/** Rendered to a string in Node (global-setup.tsx) and hydrated in the browser (ssr.test.tsx). */
export function SsrApp({ svg, lazy, onReady }: SsrAppHandles) {
  const [renders, setRenders] = useState(0);
  onReady?.(() => setRenders((count) => count + 1));
  return (
    <div data-renders={renders}>
      <div id="svg" style={box}>
        <EChart ref={svg} option={option} ssr={ssr} renderer="svg" />
      </div>
      <div id="canvas" style={box}>
        <EChart option={option} ssr={ssr} />
      </div>
      <div style={{ height: 3000 }} />
      <div id="lazy" style={box}>
        <EChart ref={lazy} option={option} ssr={ssr} renderer="svg" lazyInit />
      </div>
    </div>
  );
}
