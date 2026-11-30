/**
 * A hidden chart keeps its instance on React 19.2.0: `<Activity>`, a
 * `<Suspense>` boundary that suspends again, and a chart portaled into a shadow
 * root whose host `<Activity>` hides (19.2 hides the host only, not the
 * portal's own nodes).
 */
import { afterEach, describe, expect, it } from "vite-plus/test";
import {
  Activity,
  Suspense,
  createRef,
  use,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { EChart, type EChartHandle } from "react-use-echarts";
import { zoomOption as option } from "./options";
import "./register";

type Handle = RefObject<EChartHandle | null>;

function Chart({ handle }: { handle: Handle }) {
  return (
    <div data-chart style={{ width: 400, height: 300 }}>
      <EChart ref={handle} option={option} />
    </div>
  );
}

const pending = () => new Promise<string>(() => {});
const settled = (value: string) => Promise.resolve(value);

function Data({ resource }: { resource: Promise<string> }) {
  return <span data-resource>{use(resource)}</span>;
}

/** A chart portaled into the shadow root of a host element. */
function Shadowed({ handle }: { handle: Handle }) {
  const [shadow, setShadow] = useState<ShadowRoot | null>(null);
  return (
    <section
      data-host
      ref={(host) => {
        if (host) setShadow(host.shadowRoot ?? host.attachShadow({ mode: "open" }));
      }}
    >
      {shadow && createPortal(<Chart handle={handle} />, shadow)}
    </section>
  );
}

describe("keep-alive", () => {
  let root: Root | undefined;
  let container: HTMLElement | undefined;
  afterEach(() => {
    root?.unmount();
    container?.remove();
  });

  /** Mount `ui(initial)`; `show(state)` renders it again with another state. */
  function mount<TState>(ui: (state: TState) => ReactNode, initial: NoInfer<TState>) {
    const mounted = document.createElement("div");
    document.body.appendChild(mounted);
    container = mounted;
    const live = createRoot(mounted);
    root = live;
    live.render(ui(initial));
    return {
      container: mounted,
      show: (state: TState) => live.render(ui(state)),
    };
  }

  async function zoomed(handle: Handle) {
    await expect.poll(() => handle.current?.instance).toBeDefined();
    const instance = handle.current!.instance!;
    instance.dispatchAction({ type: "dataZoom", start: 20, end: 60 });
    return instance;
  }

  /** The instance came back as it was: same object, same zoom range, right size. */
  async function expectKept(handle: Handle, instance: NonNullable<EChartHandle["instance"]>) {
    await expect.poll(() => handle.current?.instance).toBe(instance);
    expect(instance.isDisposed()).toBeFalsy();
    const zoom = (instance.getOption() as { dataZoom: Array<{ start: number; end: number }> })
      .dataZoom[0]!;
    expect([Math.round(zoom.start), Math.round(zoom.end)]).toEqual([20, 60]);
    expect(instance.getWidth()).toBe(400);
  }

  it("keeps the instance and its zoom under <Activity>", async () => {
    const handle: Handle = createRef();
    const { container, show } = mount(
      (visible: boolean) => (
        <Activity mode={visible ? "visible" : "hidden"}>
          <Chart handle={handle} />
        </Activity>
      ),
      true,
    );
    const instance = await zoomed(handle);

    show(false);
    await expect.poll(() => handle.current?.instance).toBeUndefined();
    expect(instance.isDisposed()).toBeFalsy();

    show(true);
    await expectKept(handle, instance);
    expect(container.querySelectorAll("canvas")).toHaveLength(1);
  });

  it("keeps the instance and its zoom when a <Suspense> boundary suspends again", async () => {
    const handle: Handle = createRef();
    const { container, show } = mount(
      (resource: Promise<string>) => (
        <Suspense fallback={<p data-fallback>loading</p>}>
          <Chart handle={handle} />
          <Data resource={resource} />
        </Suspense>
      ),
      settled("one"),
    );
    const instance = await zoomed(handle);

    show(pending());
    await expect.poll(() => container.querySelector("[data-fallback]")).not.toBeNull();
    // Long enough for the resize observer to report the hidden container.
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(instance.isDisposed()).toBeFalsy();

    show(settled("two"));
    await expect.poll(() => container.querySelector("[data-resource]")?.textContent).toBe("two");
    await expectKept(handle, instance);
    expect(container.querySelectorAll("canvas")).toHaveLength(1);
  });

  it("keeps a chart portaled into a shadow root whose host <Activity> hides", async () => {
    const handle: Handle = createRef();
    const { container, show } = mount(
      (visible: boolean) => (
        <Activity mode={visible ? "visible" : "hidden"}>
          <Shadowed handle={handle} />
        </Activity>
      ),
      true,
    );
    const instance = await zoomed(handle);
    const host = container.querySelector<HTMLElement>("[data-host]")!;

    show(false);
    await expect.poll(() => host.style.display).toBe("none");
    await expect.poll(() => handle.current?.instance).toBeUndefined();
    expect(instance.isDisposed()).toBeFalsy();

    show(true);
    await expectKept(handle, instance);
    expect(host.shadowRoot!.querySelectorAll("canvas")).toHaveLength(1);
  });
});
