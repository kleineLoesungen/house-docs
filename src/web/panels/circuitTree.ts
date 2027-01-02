/** Which breaker feeds which room. Built once; a selection only marks what belongs to it. */
import { buildCircuitTree, type CircuitNode, type RoomLoad } from "../../house/circuitTree.ts";
import { findRoom, type House } from "../../house/house.ts";
import {
  fedBy,
  indexDevices,
  isPowerAssumed,
  OVERCURRENT_PROTECTION,
  traceToSupply,
} from "../../house/power.ts";
import type { Device } from "../../house/schema.ts";
import { DEVICE_TYPE_NAMES, UI } from "../../texts/de.ts";
import { deviceName } from "../../texts/names.ts";
import { button, element } from "../dom.ts";

const TEXT = UI.circuitTree;

interface RoomCard {
  node: HTMLDetailsElement;
  deviceIds: string[];
  sourceId?: string;
}

export function createCircuitTree(house: House, select: (id: string) => void) {
  const devices = indexDevices(house.devices);
  const buttons = new Map<string, HTMLElement>();
  const cards: RoomCard[] = [];

  const { roots, unpowered } = buildCircuitTree(house);
  const tree = element("ul", "tree", ...roots.map(renderNode));
  const withoutPower =
    unpowered.length === 0
      ? undefined
      : element(
          "section",
          "",
          element("h3", "", TEXT.unpowered),
          element("div", "loads", ...unpowered.map((load) => renderRoom(load))),
        );
  const node = element(
    "div",
    "page tree-window",
    element("p", "muted", TEXT.hint),
    tree,
    withoutPower,
  );

  function renderNode({ source, children, loads }: CircuitNode): HTMLElement {
    const isCircuit = OVERCURRENT_PROTECTION.has(source.type);
    const isEmpty = loads.length === 0 && children.length === 0;
    const rooms = loads.map((load) => renderRoom(load, source.id));
    const row = element(
      "div",
      isCircuit ? "branch is-circuit" : "branch",
      renderDevice(source, [source.id, source.rating]),
      element("div", "loads", ...rooms, isEmpty ? element("p", "muted", UI.circuitEmpty) : ""),
    );
    const below = children.length > 0 ? element("ul", "", ...children.map(renderNode)) : undefined;
    return element("li", "", row, below);
  }

  function renderRoom({ roomId, devices: members }: RoomLoad, sourceId?: string): HTMLElement {
    const found = roomId === undefined ? undefined : findRoom(house, roomId);
    const title = element("strong", "", found?.room.name ?? TEXT.unknownRoom);
    const floor = element("span", "muted", found?.floor.name);
    const entries = members.map((device) => element("li", "", renderDevice(device, [device.id])));
    const card = element(
      "details",
      "load",
      element("summary", "", title, " ", floor, element("div", "muted", countTypes(members))),
      element("ul", "list", ...entries),
    );
    // Without a room only the names tell where these devices are.
    card.open = found === undefined;
    cards.push({ node: card, deviceIds: members.map(({ id }) => id), sourceId });
    return card;
  }

  function renderDevice(device: Device, facts: (string | undefined)[]): HTMLElement {
    const secondLine = facts.filter(Boolean).join(" · ");
    const label = [
      element("span", "", deviceName(device)),
      element("span", "id", secondLine),
      isPowerAssumed(devices, device) ? element("span", "assumed", TEXT.assumed) : undefined,
    ];
    const result = button(label, () => select(device.id), "entry");
    result.dataset.id = device.id;
    buttons.set(device.id, result);
    return result;
  }

  /** The device itself, its way to the supply and everything that goes dead with it. */
  function relatedTo(id: string | undefined): ReadonlySet<string> {
    const device = id === undefined ? undefined : devices.get(id);
    if (!device) return new Set();
    const upstream = traceToSupply(devices, device).steps.map((step) => step.device);
    return new Set([...upstream, ...fedBy(house.devices, device.id)].map((item) => item.id));
  }

  function showSelected(id: string | undefined): void {
    const related = relatedTo(id);
    const isInTree = [...related].some((relatedId) => buttons.has(relatedId));
    node.classList.toggle("has-selection", isInTree);
    for (const [deviceId, entry] of buttons) {
      entry.classList.toggle("is-related", related.has(deviceId));
      entry.ariaPressed = String(deviceId === id);
    }
    for (const card of cards) {
      const isRelated = card.deviceIds.some((deviceId) => related.has(deviceId));
      card.node.classList.toggle("is-related", isRelated);
      const isAsked = id !== undefined && (card.sourceId === id || card.deviceIds.includes(id));
      if (isAsked) card.node.open = true;
    }
  }

  return { node, showSelected };
}

/** "3 × Steckdose, 1 × Licht" */
function countTypes(devices: Device[]): string {
  const byType = Map.groupBy(devices, ({ type }) => type);
  return [...byType]
    .map(([type, members]) => `${members.length} × ${DEVICE_TYPE_NAMES[type]}`)
    .join(", ");
}
