/** Explains the colors of cables and the sign for ends that lie under the plaster. */
import { SYSTEM_NAMES, UI } from "../texts/de.ts";
import { SYSTEM_COLORS } from "../texts/systemColors.ts";
import { element } from "./dom.ts";

export function renderSignLegend(): HTMLElement {
  const systems = (["power", "network", "smart_home"] as const).map((system) => {
    const line = element("span", "sign-line");
    line.style.background = SYSTEM_COLORS[system];
    return element("li", "", line, SYSTEM_NAMES[system]);
  });
  const mountings = (["in_box", "under_plaster"] as const).map((mounting) =>
    element("li", "", element("span", `sign-${mounting}`), UI.signNames[mounting]),
  );
  return element(
    "section",
    "signs",
    element("h3", "", UI.signs),
    element("ul", "", ...systems, ...mountings),
  );
}
