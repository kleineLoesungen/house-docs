/** One color per kind of relation, the same in the 3D view and in its legend. */
import type { Relation } from "../../house/dependencies.ts";

export const RELATION_COLORS: Record<Relation | "selected", string> = {
  selected: "#e0245e",
  source: "#f07f13",
  fed: "#1f9d61",
  control: "#7a45c8",
};
