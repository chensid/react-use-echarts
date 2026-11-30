import { describe, it, expect, vi } from "vite-plus/test";
import { act, render, renderHook } from "@testing-library/react";
import { createContext, use, useState } from "react";
import { useChartDataView, useChartTooltip } from "../portal";
import { ChartPortal } from "../components/ChartPortal";
import { createPortalStore } from "../utils/portal-store";

interface Params {
  name: string;
  value: number;
}

describe("useChartTooltip", () => {
  it("returns a stable formatter and renders nothing until ECharts asks", () => {
    const { result, rerender } = renderHook(() =>
      useChartTooltip<Params>((params) => <b>{params.name}</b>),
    );
    const { formatter } = result.current;

    rerender();

    expect(result.current.formatter).toBe(formatter);
    const { container } = render(<>{result.current.portal}</>);
    expect(container.innerHTML).toBe("");
  });

  it("returns the same portal element while the render function is unchanged", () => {
    const renderTip = (params: Params) => <b>{params.name}</b>;
    const { result, rerender } = renderHook(() => useChartTooltip<Params>(renderTip));
    const first = result.current;

    rerender();

    // React skips an element it has already rendered.
    expect(result.current.portal).toBe(first.portal);
    expect(result.current.formatter).toBe(first.formatter);
  });

  it("renders the React content into the node it hands to ECharts", () => {
    let formatter!: (params: Params) => HTMLElement;
    function Chart() {
      const tooltip = useChartTooltip<Params>((params) => (
        <span data-testid="tip">
          {params.name}: {params.value}
        </span>
      ));
      formatter = tooltip.formatter as unknown as typeof formatter;
      return <>{tooltip.portal}</>;
    }
    const { container } = render(<Chart />);

    let node!: HTMLElement;
    act(() => {
      node = formatter({ name: "A", value: 1 });
    });

    expect(node).toBeInstanceOf(HTMLElement);
    expect(node.textContent).toBe("A: 1");
    // The content lives in ECharts' DOM, not where the portal was rendered.
    expect(container.innerHTML).toBe("");
  });

  it("reuses one node and updates it for each call", () => {
    let formatter!: (params: Params) => HTMLElement;
    function Chart() {
      const tooltip = useChartTooltip<Params>((params) => <span>{params.name}</span>);
      formatter = tooltip.formatter as unknown as typeof formatter;
      return <>{tooltip.portal}</>;
    }
    render(<Chart />);

    let first!: HTMLElement;
    let second!: HTMLElement;
    act(() => {
      first = formatter({ name: "A", value: 1 });
    });
    act(() => {
      second = formatter({ name: "B", value: 2 });
    });

    expect(second).toBe(first);
    expect(second.textContent).toBe("B");
  });

  it("re-renders when ECharts mutates and reuses the same params object", () => {
    let formatter!: (params: Params) => HTMLElement;
    function Chart() {
      const tooltip = useChartTooltip<Params>((params) => <span>{params.name}</span>);
      formatter = tooltip.formatter as unknown as typeof formatter;
      return <>{tooltip.portal}</>;
    }
    render(<Chart />);
    const params = { name: "A", value: 1 };

    let node!: HTMLElement;
    act(() => {
      node = formatter(params);
    });
    params.name = "B";
    act(() => {
      formatter(params);
    });

    expect(node.textContent).toBe("B");
  });

  it("does not re-render the component that owns the chart", () => {
    const renders = vi.fn();
    let formatter!: (params: Params) => HTMLElement;
    function Chart() {
      renders();
      const tooltip = useChartTooltip<Params>((params) => <span>{params.name}</span>);
      formatter = tooltip.formatter as unknown as typeof formatter;
      return <>{tooltip.portal}</>;
    }
    render(<Chart />);
    expect(renders).toHaveBeenCalledTimes(1);

    act(() => {
      formatter({ name: "A", value: 1 });
    });
    act(() => {
      formatter({ name: "B", value: 2 });
    });

    expect(renders).toHaveBeenCalledTimes(1);
  });

  it("keeps context, state and event handlers inside the content", () => {
    const Unit = createContext("");
    let formatter!: (params: Params) => HTMLElement;
    function Content({ params }: { params: Params }) {
      const unit = use(Unit);
      const [pinned, setPinned] = useState(false);
      return (
        <button onClick={() => setPinned(true)}>
          {params.value}
          {unit}
          {pinned ? " pinned" : ""}
        </button>
      );
    }
    function Chart() {
      const tooltip = useChartTooltip<Params>((params) => <Content params={params} />);
      formatter = tooltip.formatter as unknown as typeof formatter;
      return <Unit value="%">{tooltip.portal}</Unit>;
    }
    render(<Chart />);

    let node!: HTMLElement;
    act(() => {
      node = formatter({ name: "A", value: 40 });
    });
    // ECharts puts the node into its tooltip element, somewhere in the document.
    document.body.appendChild(node);
    expect(node.textContent).toBe("40%");

    act(() => {
      node.querySelector("button")!.click();
    });
    expect(node.textContent).toBe("40% pinned");
    node.remove();
  });

  it("uses the latest render function", () => {
    let formatter!: (params: Params) => HTMLElement;
    function Chart({ suffix }: { suffix: string }) {
      const tooltip = useChartTooltip<Params>((params) => (
        <span>
          {params.name}
          {suffix}
        </span>
      ));
      formatter = tooltip.formatter as unknown as typeof formatter;
      return <>{tooltip.portal}</>;
    }
    const { rerender } = render(<Chart suffix="!" />);
    let node!: HTMLElement;
    act(() => {
      node = formatter({ name: "A", value: 1 });
    });
    expect(node.textContent).toBe("A!");

    rerender(<Chart suffix="?" />);
    expect(node.textContent).toBe("A?");
  });

  it("unmounts the content with the component and tolerates a late call", () => {
    let formatter!: (params: Params) => HTMLElement;
    function Chart() {
      const tooltip = useChartTooltip<Params>((params) => <span>{params.name}</span>);
      formatter = tooltip.formatter as unknown as typeof formatter;
      return <>{tooltip.portal}</>;
    }
    const { unmount } = render(<Chart />);
    let node!: HTMLElement;
    act(() => {
      node = formatter({ name: "A", value: 1 });
    });

    unmount();
    expect(node.textContent).toBe("");

    // ECharts may still call a formatter it holds; nothing is listening.
    expect(() => formatter({ name: "B", value: 2 })).not.toThrow();
  });
});

describe("useChartDataView", () => {
  it("returns a stable optionToContent, and the same portal element for the same render function", () => {
    const renderView = (option: { title: string }) => <p>{option.title}</p>;
    const { result, rerender } = renderHook(() => useChartDataView(renderView));
    const first = result.current;

    rerender();

    expect(result.current.optionToContent).toBe(first.optionToContent);
    expect(result.current.portal).toBe(first.portal);
  });

  it("renders the data view from the option ECharts passes in", () => {
    interface Option {
      series: Array<{ data: number[] }>;
    }
    let optionToContent!: (option: Option) => HTMLElement;
    function Chart() {
      const dataView = useChartDataView<Option>((option) => (
        <table>
          <tbody>
            {option.series[0]!.data.map((value) => (
              <tr key={value}>
                <td>{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ));
      optionToContent = dataView.optionToContent as unknown as typeof optionToContent;
      return <>{dataView.portal}</>;
    }
    render(<Chart />);

    let node!: HTMLElement;
    act(() => {
      node = optionToContent({ series: [{ data: [1, 2, 3] }] });
    });

    expect(node.querySelectorAll("td")).toHaveLength(3);
  });
});

describe("ChartPortal", () => {
  it("does not call render again while neither the payload nor the function changed", () => {
    const store = createPortalStore<Params>();
    const renderTip = vi.fn((params: Params) => <b>{params.name}</b>);
    const { rerender } = render(<ChartPortal store={store} render={renderTip} />);
    let node!: HTMLElement;
    act(() => {
      node = store.callback({ name: "A", value: 1 });
    });
    expect(node.innerHTML).toBe("<b>A</b>");
    expect(renderTip).toHaveBeenCalledTimes(1);

    rerender(<ChartPortal store={store} render={renderTip} />);

    expect(renderTip).toHaveBeenCalledTimes(1);
  });
});
