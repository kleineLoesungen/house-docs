/** The 3D view with its controls: storey, room, layers and viewing angle. */
import { findRoom, type House } from "../house/house.ts";
import type { Floor, Room } from "../house/schema.ts";
import { UI } from "../texts/de.ts";
import { button, choiceButtons, element } from "./dom.ts";
import { renderSearch } from "./panels/search.ts";
import type { Highlight } from "./scene/electrical.ts";
import { type Angle, HouseScene, type Layer } from "./scene/houseScene.ts";

const LAYERS: Layer[] = ["furniture", "devices", "cables"];

export interface RoomsView {
  node: HTMLElement;
  showRoom(roomId: string): void;
  setHighlights(highlights: ReadonlyMap<string, Highlight>): void;
}

export function createRoomsView(
  house: House,
  onSelect: (id: string | undefined) => void,
): RoomsView {
  const stage = element("div", "stage");
  const scene = createScene(stage, house, onSelect);
  let floor = house.floors[0];
  let room: Room | undefined;
  let angle: Angle = "free";

  const floorButtons = choiceButtons(
    house.floors.map((value) => ({ value, label: value.name })),
    (chosen) => show(chosen, undefined),
  );
  const angleButtons = choiceButtons<Angle>(
    [
      { value: "free", label: UI.freeView },
      { value: "top", label: UI.topView },
    ],
    (chosen) => {
      angle = chosen;
      if (floor) show(floor, room);
    },
  );
  const roomList = element("div", "list");

  function show(nextFloor: Floor, nextRoom: Room | undefined): void {
    floor = nextFloor;
    room = nextRoom;
    scene?.showFloor(nextFloor);
    scene?.frame(nextRoom?.corners ?? nextFloor.outline, angle);
    floorButtons.setActive(nextFloor);
    angleButtons.setActive(angle);
    roomList.replaceChildren(
      roomButton(UI.wholeFloor, nextRoom === undefined, () => show(nextFloor, undefined)),
      ...nextFloor.rooms.map((candidate) =>
        roomButton(candidate.name, candidate === nextRoom, () => show(nextFloor, candidate)),
      ),
    );
  }

  stage.append(angleButtons.node);
  const controls = element(
    "div",
    "controls",
    renderSearch(house, onSelect),
    element("section", "", element("h3", "", UI.floors), floorButtons.node),
    element("section", "", element("h3", "", UI.roomsHeading), roomList),
    renderLayerSwitches((layer, isVisible) => scene?.setLayerVisible(layer, isVisible)),
  );
  if (floor) show(floor, undefined);

  return {
    node: element("div", "rooms", controls, stage),
    showRoom: (roomId) => {
      const found = findRoom(house, roomId);
      if (found) show(found.floor, found.room);
    },
    setHighlights: (highlights) => scene?.setHighlights(highlights),
  };
}

/** Without WebGL the rest of the page still works, so the failure is shown in place of the view. */
function createScene(
  stage: HTMLElement,
  house: House,
  onSelect: (id: string | undefined) => void,
): HouseScene | undefined {
  try {
    return new HouseScene(stage, house, onSelect);
  } catch (cause) {
    console.error("3D view could not start", cause);
    stage.append(element("p", "message", UI.noWebGl));
    return undefined;
  }
}

function roomButton(label: string, isActive: boolean, onClick: () => void): HTMLButtonElement {
  const node = button(label, onClick);
  node.ariaPressed = String(isActive);
  return node;
}

function renderLayerSwitches(onChange: (layer: Layer, isVisible: boolean) => void): HTMLElement {
  const switches = LAYERS.map((layer) => {
    const input = element("input", "");
    input.type = "checkbox";
    input.checked = true;
    input.addEventListener("change", () => onChange(layer, input.checked));
    return element("label", "", input, UI.layerNames[layer]);
  });
  return element("section", "", element("h3", "", UI.layers), ...switches);
}
