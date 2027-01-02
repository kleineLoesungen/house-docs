/** One color per system, the same in the 3D view, its legend and the PDF. */
import type { System } from "../house/schema.ts";

export const SYSTEM_COLORS: Record<System, string> = {
  power: "#2f7fd0",
  network: "#33913a",
  smart_home: "#7a4fb5",
};
