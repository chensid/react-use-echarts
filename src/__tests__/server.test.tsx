// @vitest-environment node
/**
 * Server rendering with the real ECharts (no DOM in this environment):
 * `renderChartToSVGString`, `<EChartStatic>`, and the markup `<EChart ssr>`
 * produces on the server.
 */
import { describe, it, expect, vi, beforeAll, afterEach } from "vite-plus/test";
import { renderToStaticMarkup, renderToString } from "react-dom/server";
import * as echarts from "echarts/core";
import { EChart } from "../components/EChart";
import { EChartsProvider } from "../components/EChartsProvider";
import { EChartStatic, registerEchartsFull, renderChartToSVGString } from "../server";
import { useChartDataView, useChartTooltip } from "../portal";
import { useLazyInit } from "../hooks/use-lazy-init";
import { registerCustomTheme } from "../themes";
import type { EChartsOption } from "echarts";

const option: EChartsOption = {
  backgroundColor: "transparent",
  xAxis: { type: "category", data: ["a", "b", "c"] },
  yAxis: { type: "value" },
  series: [{ type: "bar", data: [1, 2, 3], animation: false }],
};
const size = { width: 300, height: 200 };
// ECharts throws on a missing option; an unknown series type is only logged.
const bad = null as unknown as EChartsOption;
const init = echarts.init as ReturnType<typeof vi.fn>;

// The real ECharts, with `init` observable.
vi.mock("echarts/core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("echarts/core")>();
  return { ...actual, init: vi.fn(actual.init) };
});

// zrender numbers the ids it writes into the markup; they differ per render.
const normalize = (svg: string) => svg.replace(/zr\d+-[\w-]+/g, "zr");

beforeAll(() => {
  registerEchartsFull();
});

afterEach(() => {
  vi.restoreAllMocks();
  init.mockClear();
});

describe("this environment", () => {
  it("has no DOM", () => {
    expect(typeof document).toBe("undefined");
  });
});

describe("renderChartToSVGString", () => {
  it("renders an option to SVG markup of the requested size", () => {
    const svg = renderChartToSVGString(option, size);
    expect(svg).toMatch(/^<svg /);
    expect(svg).toContain('width="300"');
    expect(svg).toContain('height="200"');
    expect(svg).toContain('viewBox="0 0 300 200"');
    // Three bars.
    expect(svg.match(/<path /g)!.length).toBeGreaterThanOrEqual(3);
  });

  it("leaves the viewBox out on request", () => {
    expect(renderChartToSVGString(option, { ...size, useViewBox: false })).not.toContain("viewBox");
  });

  it("applies a theme by name or object, and treats auto as the default", () => {
    const themed: EChartsOption = { ...option, backgroundColor: undefined };
    const plain = normalize(renderChartToSVGString(themed, size));

    const dark = normalize(renderChartToSVGString(themed, { ...size, theme: "dark" }));
    expect(dark).not.toBe(plain);

    const custom = renderChartToSVGString(themed, { ...size, theme: { color: ["#123456"] } });
    expect(custom).toContain("#123456");

    registerCustomTheme("server-brand", { color: ["#654321"] });
    expect(renderChartToSVGString(themed, { ...size, theme: "server-brand" })).toContain("#654321");

    expect(normalize(renderChartToSVGString(themed, { ...size, theme: "auto" }))).toBe(plain);
    expect(normalize(renderChartToSVGString(themed, { ...size, theme: "light" }))).toBe(plain);
  });

  it("passes the locale to ECharts", () => {
    renderChartToSVGString(option, { ...size, locale: "ZH" });
    expect(init).toHaveBeenCalledWith(null, null, {
      renderer: "svg",
      ssr: true,
      width: 300,
      height: 200,
      locale: "ZH",
    });
  });

  it("disposes the instance, also when the option is rejected", () => {
    renderChartToSVGString(option, size);
    expect(init.mock.results[0]!.value.isDisposed()).toBe(true);

    expect(() => renderChartToSVGString(bad, size)).toThrow();
    expect(init.mock.results[1]!.value.isDisposed()).toBe(true);
  });
});

describe("<EChartStatic>", () => {
  it("renders the chart into a sized div", () => {
    const html = renderToStaticMarkup(<EChartStatic option={option} {...size} />);
    expect(html).toMatch(/^<div style="width:300px;height:200px"><svg /);
    expect(html).toMatch(/<\/svg><\/div>$/);
  });

  it("forwards div attributes and lets style override the size", () => {
    const html = renderToStaticMarkup(
      <EChartStatic
        option={option}
        {...size}
        useViewBox={false}
        theme="dark"
        locale="ZH"
        className="chart"
        aria-label="Sales"
        style={{ width: "100%", maxWidth: 600 }}
      />,
    );
    expect(html).toContain('class="chart"');
    expect(html).toContain('aria-label="Sales"');
    expect(html).toContain('style="width:100%;height:200px;max-width:600px"');
    expect(html).not.toContain("viewBox");
  });

  it("is a plain function: callable without a React render", () => {
    const element = EChartStatic({ option, ...size });
    expect(element.type).toBe("div");
  });
});

describe("<EChart ssr> on the server", () => {
  it("renders nothing into the container without ssr", () => {
    const html = renderToString(<EChart option={option} />);
    expect(html).toBe('<div style="width:100%;height:100%"></div>');
  });

  it("renders the chart as SVG inside the container", () => {
    const html = renderToString(<EChart option={option} ssr={size} className="chart" />);
    expect(html).toMatch(/^<div class="chart" style="width:100%;height:100%"><svg /);
    expect(html).toContain('width="300"');
  });

  it("uses the chart's theme and locale, falling back to the provider's", () => {
    renderToString(
      <EChartsProvider theme="dark" initOpts={{ locale: "ZH" }}>
        <EChart option={option} ssr={size} />
      </EChartsProvider>,
    );
    expect(init).toHaveBeenLastCalledWith(null, "dark", expect.objectContaining({ locale: "ZH" }));

    renderToString(
      <EChartsProvider theme="dark" initOpts={{ locale: "ZH" }}>
        <EChart option={option} ssr={size} theme="light" initOpts={{ locale: "EN" }} />
      </EChartsProvider>,
    );
    expect(init).toHaveBeenLastCalledWith(null, null, expect.objectContaining({ locale: "EN" }));
  });

  it("reports a failing render through onError and leaves the container empty", () => {
    const onError = vi.fn();
    const providerOnError = vi.fn();
    const html = renderToString(<EChart option={bad} ssr={size} onError={onError} />);
    expect(html).toBe('<div style="width:100%;height:100%"></div>');
    expect(onError).toHaveBeenCalledTimes(1);

    renderToString(
      <EChartsProvider onError={providerOnError}>
        <EChart option={bad} ssr={size} />
      </EChartsProvider>,
    );
    expect(providerOnError).toHaveBeenCalledTimes(1);
  });

  it("logs a failing render when there is no onError", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    renderToString(<EChart option={bad} ssr={size} />);

    expect(errorSpy).toHaveBeenCalledWith("ECharts server render failed:", expect.anything());
  });
});

describe("react-use-echarts/portal on the server", () => {
  it("renders nothing: ECharts only asks for tooltip content in a browser", () => {
    function Chart() {
      const tooltip = useChartTooltip(() => <b>tip</b>);
      return <section>{tooltip.portal}</section>;
    }
    expect(renderToString(<Chart />)).toBe("<section></section>");
  });

  it("renders nothing for the data view either", () => {
    function Chart() {
      const dataView = useChartDataView(() => <table />);
      return <section>{dataView.portal}</section>;
    }
    expect(renderToString(<Chart />)).toBe("<section></section>");
  });
});

describe("client-only inputs on the server", () => {
  it("useLazyInit reports not-yet-visible", () => {
    function Lazy() {
      const { ref, isInView } = useLazyInit(true);
      return <div ref={ref}>{String(isInView)}</div>;
    }
    expect(renderToString(<Lazy />)).toBe("<div>false</div>");
  });

  it("followDevicePixelRatio changes nothing: there is no ratio to follow", () => {
    const plain = renderToString(<EChart option={option} ssr={size} />);
    const following = renderToString(<EChart option={option} ssr={size} followDevicePixelRatio />);
    expect(normalize(following)).toBe(normalize(plain));
  });

  it('theme="auto" renders the default theme: the color scheme is unknown there', () => {
    const html = renderToString(<EChart option={option} ssr={size} theme="auto" />);
    expect(html).toContain("<svg");
    expect(init).toHaveBeenLastCalledWith(null, null, expect.objectContaining({ ssr: true }));
  });
});
