import { createContext } from "react";
import type { EChartsDefaults } from "./types";

/**
 * Chart defaults for the subtree, or `null` outside any provider (see
 * components/EChartsProvider).
 * 子树内的图表默认值；不在任何 provider 内时为 `null`。
 */
export const EChartsContext = createContext<EChartsDefaults | null>(null);
