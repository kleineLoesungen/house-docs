/** The electrical view: circuits as a tree, or the panels as they look when the door is open. */
import type { House } from "../house/house.ts";
import { UI } from "../texts/de.ts";
import { choiceButtons, element, markSelected } from "./dom.ts";
import { createCircuitTree } from "./panels/circuitTree.ts";
import { renderPanels } from "./panels/panels.ts";

type Mode = keyof typeof UI.electricalModes;

const MODES: Mode[] = ["circuits", "panels"];

export function createElectricalView(house: House, select: (id: string) => void) {
  let mode: Mode = "circuits";
  const tree = createCircuitTree(house, select);
  const panels = renderPanels(house, select);
  const content = element("div", "");
  const choices = choiceButtons(
    MODES.map((value) => ({ value, label: UI.electricalModes[value] })),
    showMode,
  );
  const node = element("div", "", element("div", "modes", choices.node), content);
  showMode(mode);

  function showMode(next: Mode): void {
    mode = next;
    choices.setActive(mode);
    content.replaceChildren(mode === "circuits" ? tree.node : panels);
  }

  function showSelected(id: string | undefined): void {
    tree.showSelected(id);
    markSelected(panels, id);
  }

  return { node, showSelected, showPanels: () => showMode("panels") };
}
