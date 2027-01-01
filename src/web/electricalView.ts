/** The electrical view: circuits as a tree, or the panels as they look when the door is open. */
import type { House } from "../house/house.ts";
import { UI } from "../texts/de.ts";
import { choiceButtons, element } from "./dom.ts";
import { createCircuitTree } from "./panels/circuitTree.ts";
import { renderPanels } from "./panels/panels.ts";

type Mode = keyof typeof UI.electricalModes;

const MODES: Mode[] = ["circuits", "panels"];

export function createElectricalView(house: House, select: (id: string) => void) {
  let mode: Mode = "circuits";
  let selectedId: string | undefined;
  const tree = createCircuitTree(house, select);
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
    // The panel drawing marks the selected module, so it is drawn again for each selection.
    content.replaceChildren(
      mode === "circuits" ? tree.node : renderPanels(house, selectedId, select),
    );
  }

  function showSelected(id: string | undefined): void {
    selectedId = id;
    tree.showSelected(id);
    if (mode === "panels") showMode(mode);
  }

  return { node, showSelected, showPanels: () => showMode("panels") };
}
