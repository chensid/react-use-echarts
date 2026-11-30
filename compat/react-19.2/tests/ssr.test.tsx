/**
 * `<EChart ssr>` hydrating over markup rendered on a server, on React 19.2.0.
 * React DOM 19.2 writes `innerHTML` again whenever `dangerouslySetInnerHTML`
 * is a new object (19.3 compares the strings), which wiped the chart.
 */
import { afterEach, describe, expect, inject, it } from "vite-plus/test";
import { createRef } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import type { EChartHandle } from "react-use-echarts";
import "./register";
import { SsrApp } from "./ssr-app";

const count = (selector: string) => document.querySelectorAll(selector).length;

describe("<EChart ssr> hydration", () => {
  let root: Root | undefined;
  let container: HTMLElement | undefined;
  afterEach(() => {
    root?.unmount();
    container?.remove();
  });

  it("keeps one chart surface per chart through hydration, re-renders and lazy init", async () => {
    const serverHtml = inject("serverHtml");
    expect(serverHtml.match(/<svg/g)).toHaveLength(3);
    container = document.createElement("div");
    container.innerHTML = serverHtml;
    document.body.appendChild(container);

    const svg = createRef<EChartHandle>();
    const lazy = createRef<EChartHandle>();
    const errors: unknown[] = [];
    let rerender!: () => void;
    root = hydrateRoot(
      container,
      <SsrApp svg={svg} lazy={lazy} onReady={(fn) => (rerender = fn)} />,
      { onRecoverableError: (error) => errors.push(error) },
    );

    await expect.poll(() => svg.current?.instance).toBeDefined();
    const state = () => ({
      svg: count("#svg svg"),
      canvas: [count("#canvas svg"), count("#canvas canvas")],
      lazy: [count("#lazy svg"), lazy.current?.instance !== undefined],
    });
    // The lazy chart is below the fold: its server placeholder stays.
    const live = { svg: 1, canvas: [0, 1], lazy: [1, false] };
    await expect.poll(state).toEqual(live);

    rerender();
    await expect.poll(() => container!.firstElementChild!.getAttribute("data-renders")).toBe("1");
    expect(state()).toEqual(live);

    document.getElementById("lazy")!.scrollIntoView();
    await expect.poll(() => lazy.current?.instance).toBeDefined();
    rerender();
    await expect.poll(() => container!.firstElementChild!.getAttribute("data-renders")).toBe("2");
    // The placeholder is replaced by the live chart, not joined by it.
    expect(state()).toEqual({ ...live, lazy: [1, true] });
    expect(errors).toEqual([]);
  });
});
