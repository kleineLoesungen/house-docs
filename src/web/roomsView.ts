/** The 3D view with its controls: storey, room, layers and viewing angle. */
import { movePiece, withPiece } from "../house/design.ts";
import { fromFirstCorner } from "../house/geometry.ts";
import { findRoom, type House } from "../house/house.ts";
import { findItemOrItsPanel, type ItemSpot, listItemsInRoom, spotOf } from "../house/roomItems.ts";
import type { Floor, Room } from "../house/schema.ts";
import { UI } from "../texts/de.ts";
import { putDesign } from "./design/api.ts";
import { DesignPanel } from "./design/designPanel.ts";
import { DesignStore } from "./design/designStore.ts";
import type { Selection } from "./design/selection.ts";
import { renderVariantButtons } from "./design/variantList.ts";
import { button, choiceButtons, element, markSelected } from "./dom.ts";
import { renderMeasureBox } from "./measureBox.ts";
import { type Measured, measureDeviceOrPanel, measureSelection } from "./measureTarget.ts";
import { renderRoomItems } from "./panels/roomItems.ts";
import type { Picked } from "./scene/arranger.ts";
import type { Highlight } from "./scene/electrical.ts";
import { type Angle, HouseScene, type Layer, type SceneEvents } from "./scene/houseScene.ts";
import { renderBar } from "./windowBar.ts";

type View = Angle | "inside";

/** Stands for the whole storey in the list of rooms. Ids of rooms are never empty. */
const WHOLE_FLOOR = "";
const LAYERS: Layer[] = ["furniture", "devices", "cables"];

export interface RoomsView {
  node: HTMLElement;
  enterRoom(roomId: string): void;
  /** Shows the whole storey again. */
  leaveRoom(): void;
  /** The room that is shown, or undefined for a whole storey. */
  shownRoomId(): string | undefined;
  /**
   * Leads to a device, panel or cable. Something inside a panel is shown at that panel. Does nothing
   * for things without a place.
   */
  goTo(id: string): void;
  /** @param id selected device, panel or cable; its dimensions are shown as well */
  showSelected(id: string | undefined, highlights: ReadonlyMap<string, Highlight>): void;
}

export interface DesignData {
  revisions: Record<string, string>;
  textures: string[];
}

export function createRoomsView(
  house: House,
  { revisions, textures }: DesignData,
  onSelect: (id: string | undefined) => void,
  onRoomChange: () => void,
): RoomsView {
  const stage = element("div", "stage");
  const scene = createScene(stage, house, {
    onSelect,
    onEnterRoom: (roomId) => {
      // Whoever walks through a door may still be following the selected cable.
      if (view !== "inside") dropSelectionOutside(roomId);
      showRoom(roomId, "inside");
    },
    onMeasure: (picked) => {
      measuredTarget = picked;
      showMeasurement();
    },
    onPick: (roomId, picked) => {
      room = findRoom(house, roomId)?.room;
      selection = picked;
      showSelection();
      renderRoomList();
      renderItemList();
    },
    onDrag: ({ room: ownRoom, index, piece }, [x, y], dragKey) => {
      const [originX, originY] = fromFirstCorner(ownRoom, [0, 0]);
      const moved = movePiece(ownRoom, piece, [x - originX, y - originY]);
      if (!moved) return;
      const design = store.get(ownRoom.id);
      store.change(withPiece(design, index, moved), dragKey);
    },
  });
  const store = new DesignStore(house.designs, revisions, putDesign);
  let selection: Selection | undefined;
  let isArranging = false;
  let selectedId: string | undefined;
  /** Wall or furniture clicked while not arranging. */
  let measuredTarget: Picked | undefined;
  const designPanel = new DesignPanel({
    store,
    textures,
    onSelect: (chosen) => {
      selection = chosen;
      showSelection();
    },
    onShowVariant: showVariant,
    roomHeight: (shownRoom) => findRoom(house, shownRoom.id)?.floor.height ?? 0,
    spotInView: (shownRoom) => scene?.spotInView(shownRoom),
  });
  store.onChange((design) => {
    scene?.showDesign(design);
    if (design.room !== room?.id) return;
    renderVariants();
    scene?.showSelection(room, isArranging ? selection : undefined);
    showMeasurement();
  });
  window.addEventListener("beforeunload", (event) => {
    // Makes the browser ask before unsaved changes are lost.
    if (store.hasUnsavedChanges) event.preventDefault();
  });
  let floor = house.floors[0];
  let room: Room | undefined;
  let view: View = "free";
  const hint = element("p", "hint");
  const title = element("span", "");

  const floorButtons = choiceButtons(
    house.floors.map((value) => ({ value, label: value.name })),
    (chosen) => {
      if (chosen !== floor) onSelect(undefined);
      show(chosen, undefined, fromOutside(view));
    },
  );
  const viewButtons = choiceButtons<View>(
    [
      { value: "inside", label: UI.insideView },
      { value: "free", label: UI.freeView },
      { value: "top", label: UI.topView },
    ],
    (chosen) => {
      const place = selectedId && findItemOrItsPanel(house, selectedId);
      if (chosen === "inside" && place) goTo(place.id);
      else if (floor) show(floor, room, chosen);
    },
  );
  const roomList = element("div", "group");
  let listedFloor: Floor | undefined;
  /** Room whose things are listed. The list stays as it is while the room does, to keep its place. */
  let listedRoom: Room | undefined;
  const itemHost = element("section", "");
  const variantHost = element("section", "variants");
  const measureHost = element("div", "measure-host");
  const arrangeButton = button(UI.design.start, () => setArranging(!isArranging), "arrange");

  function show(
    nextFloor: Floor,
    chosenRoom: Room | undefined,
    nextView: View,
    facing?: ItemSpot,
  ): void {
    // Without a chosen room, "inside" starts in the first one.
    const nextRoom = chosenRoom ?? (nextView === "inside" ? nextFloor.rooms[0] : undefined);
    if (nextRoom !== room) selection = undefined;
    floor = nextFloor;
    room = nextRoom;
    view = nextRoom ? nextView : fromOutside(nextView);
    scene?.showFloor(nextFloor);
    if (view === "inside" && nextRoom) scene?.enterRoom(nextRoom, facing);
    else scene?.frame(nextRoom?.corners ?? nextFloor.outline, fromOutside(view));
    floorButtons.setActive(nextFloor);
    viewButtons.setActive(view);
    title.textContent = room ? `${room.name}, ${floor.name}` : floor.name;
    showHint();
    showSelection();
    showMeasurement();
    renderRoomList();
    renderItemList();
    renderVariants();
    onRoomChange();
  }

  function showVariant(name: string): void {
    if (!room) return;
    // The other variant has other furniture, so a selected piece would be a different one.
    selection = undefined;
    measuredTarget = undefined;
    store.showVariant(room.id, name);
    showSelection();
  }

  /** While arranging, the design panel offers the variants instead. */
  function renderVariants(): void {
    const buttons =
      room && !isArranging ? renderVariantButtons(store, room.id, showVariant) : undefined;
    variantHost.hidden = buttons === undefined;
    if (buttons) variantHost.replaceChildren(element("h3", "", UI.variants.heading), buttons);
  }

  function renderRoomList(): void {
    if (floor && floor !== listedFloor) listRoomsOf(floor);
    listedFloor = floor;
    markSelected(roomList, room?.id ?? WHOLE_FLOOR);
  }

  function listRoomsOf(shownFloor: Floor): void {
    roomList.replaceChildren(
      roomButton(WHOLE_FLOOR, UI.wholeFloor, () => show(shownFloor, undefined, fromOutside(view))),
      ...shownFloor.rooms.map((candidate) =>
        roomButton(candidate.id, candidate.name, () => {
          dropSelectionOutside(candidate.id);
          // While arranging, the chosen view stays, for example the one from above.
          show(shownFloor, candidate, isArranging ? view : "inside");
        }),
      ),
    );
  }

  function renderItemList(): void {
    const roomToList = isArranging ? undefined : room;
    if (roomToList !== listedRoom) listItemsOf(roomToList);
    listedRoom = roomToList;
    markSelected(itemHost, selectedId);
  }

  function listItemsOf(roomToList: Room | undefined): void {
    const items = roomToList ? listItemsInRoom(house, roomToList.id) : [];
    itemHost.hidden = items.length === 0;
    itemHost.replaceChildren(
      element("h3", "", UI.roomItems(items.length)),
      renderRoomItems(items, ({ id }) => {
        onSelect(id);
        goTo(id);
      }),
    );
  }

  /** A selection in another room would show details that do not belong to the picture. */
  function dropSelectionOutside(roomId: string): void {
    if (selectedId === undefined) return;
    if (findItemOrItsPanel(house, selectedId)?.location.room !== roomId) onSelect(undefined);
  }

  function goTo(id: string): void {
    const item = findItemOrItsPanel(house, id);
    const found = item && findRoom(house, item.location.room);
    if (!found) {
      showFloorOfCable(id);
      return;
    }
    if (isArranging) setArranging(false);
    show(found.floor, found.room, "inside", spotOf(found.floor, found.room, item));
  }

  function showFloorOfCable(id: string): void {
    const route = house.cables.find((cable) => cable.id === id)?.route;
    const cableFloor = house.floors.find((candidate) => candidate.id === route?.floor);
    if (cableFloor && cableFloor !== floor) show(cableFloor, undefined, fromOutside(view));
  }

  function showHint(): void {
    const viewHint = view === "inside" ? UI.walkingHint : UI.overviewHint;
    hint.textContent = isArranging ? UI.design.hint : viewHint;
  }

  function showSelection(): void {
    designPanel.show(room, selection);
    scene?.showSelection(room, isArranging ? selection : undefined);
    if (isArranging) showMeasurement();
  }

  /** Draws the dimensions of what is selected, if it is on the storey that is shown. */
  function showMeasurement(): void {
    const found = findMeasured();
    const measured = found?.floor === floor ? found : undefined;
    scene?.showMeasurement(measured?.measurement);
    // While arranging, the panel next to the view already shows size and position.
    const isListed = measured !== undefined && !isArranging;
    measureHost.replaceChildren(
      ...(isListed
        ? [renderMeasureBox(measured.title, measured.measurement, closeMeasurement)]
        : []),
    );
  }

  function findMeasured(): Measured | undefined {
    if (selectedId !== undefined) return measureDeviceOrPanel(house, selectedId);
    const target = isArranging
      ? room && selection && { roomId: room.id, selection }
      : measuredTarget;
    const found = target && findRoom(house, target.roomId);
    if (!found) return undefined;
    return measureSelection(found.floor, found.room, store.get(target.roomId), target.selection);
  }

  function closeMeasurement(): void {
    measuredTarget = undefined;
    if (selectedId !== undefined) onSelect(undefined);
    showMeasurement();
  }

  function setArranging(isOn: boolean): void {
    isArranging = isOn;
    selection = undefined;
    measuredTarget = undefined;
    scene?.setArranging(isOn);
    arrangeButton.textContent = isOn ? UI.design.finish : UI.design.start;
    node.classList.toggle("is-arranging", isOn);
    designPanel.node.hidden = !isOn;
    showHint();
    showSelection();
    showMeasurement();
    renderItemList();
    renderVariants();
    // The details of a device would take the space of the design panel.
    if (isOn) onSelect(undefined);
  }

  function showRoom(roomId: string, nextView: View): void {
    const found = findRoom(house, roomId);
    if (found) show(found.floor, found.room, nextView);
  }

  stage.append(viewButtons.node, arrangeButton, hint, measureHost);
  const controls = element(
    "div",
    "controls",
    renderBar(UI.roomsHeading),
    floorButtons.node,
    roomList,
    itemHost,
    variantHost,
    renderLayerSwitches((layer, isVisible) => scene?.setLayerVisible(layer, isVisible)),
  );
  // Beside the design panel this bar tells which room is being furnished.
  const picture = element("section", "picture", renderBar(title), stage);
  const node = element("div", "rooms", controls, picture, designPanel.node);
  if (floor) show(floor, undefined, view);
  setArranging(false);

  return {
    node,
    enterRoom: (roomId) => showRoom(roomId, "inside"),
    leaveRoom: () => {
      if (floor && room) show(floor, undefined, fromOutside(view));
    },
    shownRoomId: () => room?.id,
    goTo,
    showSelected: (id, highlights) => {
      selectedId = id;
      if (id !== undefined) measuredTarget = undefined;
      scene?.setHighlights(highlights);
      markSelected(itemHost, id);
      showMeasurement();
    },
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

function roomButton(id: string, label: string, onClick: () => void): HTMLButtonElement {
  const node = button(label, onClick);
  node.dataset.id = id;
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
