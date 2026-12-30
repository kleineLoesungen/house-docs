/** The 3D view with its controls: storey, room, layers and viewing angle. */
import { findRoom, type House } from "../house/house.ts";
import type { Floor, Room } from "../house/schema.ts";
import { UI } from "../texts/de.ts";
import { button, choiceButtons, element } from "./dom.ts";
import { renderSearch } from "./panels/search.ts";
import type { Highlight } from "./scene/electrical.ts";
import { type Angle, HouseScene, type Layer, type SceneEvents } from "./scene/houseScene.ts";

type View = Angle | "inside";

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
  const scene = createScene(stage, house, {
    onSelect,
    onEnterRoom: (roomId) => showRoom(roomId, "inside"),
  });
  let floor = house.floors[0];
  let room: Room | undefined;
  let view: View = "free";
  const hint = element("p", "hint");

  const floorButtons = choiceButtons(
    house.floors.map((value) => ({ value, label: value.name })),
    (chosen) => show(chosen, undefined, fromOutside(view)),
  );
  const viewButtons = choiceButtons<View>(
    [
      { value: "inside", label: UI.insideView },
      { value: "free", label: UI.freeView },
      { value: "top", label: UI.topView },
    ],
    (chosen) => {
      if (floor) show(floor, room, chosen);
    },
  );
  const roomList = element("div", "list");

  function show(nextFloor: Floor, chosenRoom: Room | undefined, nextView: View): void {
    // Without a chosen room, "inside" starts in the first one.
    const nextRoom = chosenRoom ?? (nextView === "inside" ? nextFloor.rooms[0] : undefined);
    floor = nextFloor;
    room = nextRoom;
    view = nextRoom ? nextView : fromOutside(nextView);
    scene?.showFloor(nextFloor);
    if (view === "inside" && nextRoom) scene?.enterRoom(nextRoom);
    else scene?.frame(nextRoom?.corners ?? nextFloor.outline, fromOutside(view));
    floorButtons.setActive(nextFloor);
    viewButtons.setActive(view);
    hint.textContent = view === "inside" ? UI.walkingHint : UI.overviewHint;
    roomList.replaceChildren(
      roomButton(UI.wholeFloor, nextRoom === undefined, () =>
        show(nextFloor, undefined, fromOutside(view)),
      ),
      ...nextFloor.rooms.map((candidate) =>
        roomButton(candidate.name, candidate === nextRoom, () =>
          show(nextFloor, candidate, "inside"),
        ),
      ),
    );
  }

  function showRoom(roomId: string, nextView: View): void {
    const found = findRoom(house, roomId);
    if (found) show(found.floor, found.room, nextView);
  }

  stage.append(viewButtons.node, hint);
  const controls = element(
    "div",
    "controls",
    renderSearch(house, onSelect),
    element("section", "", element("h3", "", UI.floors), floorButtons.node),
    element("section", "", element("h3", "", UI.roomsHeading), roomList),
    renderLayerSwitches((layer, isVisible) => scene?.setLayerVisible(layer, isVisible)),
  );
  if (floor) show(floor, undefined, view);

  return {
    node: element("div", "rooms", controls, stage),
    // From above, the selected device and its cables are easier to find than at eye level.
    showRoom: (roomId) => showRoom(roomId, fromOutside(view)),
    setHighlights: (highlights) => scene?.setHighlights(highlights),
  };
}

/** The view to use when no single room is entered. */
function fromOutside(view: View): Angle {
  return view === "inside" ? "free" : view;
}

/** Without WebGL the rest of the page still works, so the failure is shown in place of the view. */
function createScene(
  stage: HTMLElement,
  house: House,
  events: SceneEvents,
): HouseScene | undefined {
  try {
    return new HouseScene(stage, house, events);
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
