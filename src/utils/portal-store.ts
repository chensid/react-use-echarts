/** What ECharts last asked for, and the node it was handed for it. */
export interface Snapshot<TPayload> {
  payload: TPayload;
  container: HTMLElement;
}

export interface PortalStore<TPayload> {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => Snapshot<TPayload> | null;
  /** The function handed to ECharts. */
  callback: (payload: TPayload) => HTMLElement;
}

export function createPortalStore<TPayload>(): PortalStore<TPayload> {
  let container: HTMLElement | undefined;
  let snapshot: Snapshot<TPayload> | null = null;
  const listeners = new Set<() => void>();
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
    callback(payload) {
      // Created on first use: ECharts only calls this in a browser.
      container ??= document.createElement("div");
      // A new snapshot object per call: ECharts may reuse and mutate one payload object.
      snapshot = { payload, container };
      for (const listener of listeners) listener();
      return container;
    },
  };
}
