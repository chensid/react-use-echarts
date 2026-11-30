import { useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { PortalStore } from "../utils/portal-store";

function readNothing(): null {
  return null;
}

/**
 * The only component that re-renders when ECharts asks for content — the
 * component calling the hook does not, so a tooltip following the pointer
 * never re-renders (or re-applies the option of) the chart around it.
 */
export function ChartPortal<TPayload>({
  store,
  render,
}: {
  store: PortalStore<TPayload>;
  render: (payload: TPayload) => ReactNode;
}) {
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, readNothing);
  return snapshot ? createPortal(render(snapshot.payload), snapshot.container) : null;
}
