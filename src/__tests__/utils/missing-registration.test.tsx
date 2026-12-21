/**
 * The missing-registration hint against the real ECharts, with nothing
 * registered: the hint matches ECharts' own error text, which a mocked
 * `echarts.init` cannot confirm. Keep this file free of `echarts.use()` —
 * registrations are global to its module graph.
 */
import { describe, it, expect, vi } from "vite-plus/test";
import { render } from "@testing-library/react";
import { EChart } from "../../components/EChart";
import { withNodeEnv } from "../helpers";

describe("missing-registration hint", () => {
  it("is printed in dev when no renderer is registered", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const onError = vi.fn();
    withNodeEnv("development", () => {
      render(<EChart option={{ series: [] }} onError={onError} />);
    });

    expect(onError).toHaveBeenCalledTimes(1);
    expect(String(onError.mock.calls[0]![0])).toContain("is not imported");
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("registerEchartsFull()"));
  });
});
