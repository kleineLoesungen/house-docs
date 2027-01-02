/** Everything known about the selected device, panel or cable. */
import type { House } from "../../house/house.ts";
import {
  controlledBy,
  fedBy,
  fedDirectlyBy,
  indexDevices,
  isPowerAssumed,
  OVERCURRENT_PROTECTION,
  parseReference,
  traceToSupply,
} from "../../house/power.ts";
import type { Cable, Device, DeviceType, Panel } from "../../house/schema.ts";
import { systemOf, systemOfCable } from "../../house/system.ts";
import {
  DEVICE_TYPE_NAMES,
  MOUNTING_NAMES,
  PANEL_MOUNTING_NAMES,
  SYSTEM_NAMES,
  UI,
} from "../../texts/de.ts";
import { deviceTitle, roomNameOfDevice, titleOf } from "../../texts/names.ts";
import { button, type Child, element } from "../dom.ts";
import { renderBar } from "../windowBar.ts";

const TEXT = UI.details;
const PROTECTION: ReadonlySet<DeviceType> = new Set(["rcd", ...OVERCURRENT_PROTECTION]);

export interface DetailsActions {
  select(id: string): void;
  close(): void;
  showInRoom(id: string): void;
}

/** @returns undefined if nothing has this id */
export function renderDetails(
  house: House,
  id: string,
  actions: DetailsActions,
): HTMLElement | undefined {
  const device = house.devices.find((candidate) => candidate.id === id);
  if (device) return renderDevice(house, device, actions);
  const panel = house.panels.find((candidate) => candidate.id === id);
  if (panel) return renderPanel(house, panel, actions);
  const cable = house.cables.find((candidate) => candidate.id === id);
  if (cable) return renderCable(house, cable, actions);
  return undefined;
}

function renderDevice(house: House, device: Device, actions: DetailsActions): HTMLElement {
  const controllers = device.controlled_by
    .map((reference) => house.devices.find(({ id }) => id === parseReference(reference).id))
    .filter((controller) => controller !== undefined);
  const cables = house.cables.filter((cable) =>
    [cable.from, cable.to].some((reference) => parseReference(reference).id === device.id),
  );
  const isPlaced = roomNameOfDevice(house, device) !== undefined;
  const isPowerDevice = systemOf(device) === "power";

  return element(
    "aside",
    "details",
    renderBar(deviceTitle(house, device), actions.close),
    element("p", "id", device.id),
    renderFacts([
      [TEXT.type, DEVICE_TYPE_NAMES[device.type]],
      [TEXT.rating, device.rating],
      [TEXT.model, device.model],
      [TEXT.room, roomNameOfDevice(house, device)],
      [TEXT.position, describeLocation(house, device)],
      [TEXT.mounting, device.mounting && MOUNTING_NAMES[device.mounting]],
      [TEXT.system, isPowerDevice ? undefined : SYSTEM_NAMES[systemOf(device)]],
      [TEXT.affectedRooms, affectedRooms(house, device)],
      [TEXT.note, device.note],
    ]),
    isPlaced ? button(TEXT.show, () => actions.showInRoom(device.id)) : undefined,
    device.power_from ? renderChain(house, device, actions) : undefined,
    renderDeviceList(house, TEXT.feeds, fedDirectlyBy(house.devices, device.id), actions),
    renderDeviceList(house, TEXT.controlledBy, controllers, actions),
    renderDeviceList(house, TEXT.controls, controlledBy(house.devices, device.id), actions),
    renderCableList(house, cables, actions),
    renderPhotos(device.photos),
  );
}

/** Rooms in which something goes dead when this device is switched off. */
function affectedRooms(house: House, device: Device): string | undefined {
  if (!PROTECTION.has(device.type)) return undefined;
  const consumers = fedBy(house.devices, device.id).filter(
    ({ location }) => location && "room" in location,
  );
  const names = consumers.map((consumer) => roomNameOfDevice(house, consumer));
  return [...new Set(names)].join(", ") || undefined;
}

function renderPanel(house: House, panel: Panel, actions: DetailsActions): HTMLElement {
  const inside = house.devices.filter(
    ({ location }) => location && "panel" in location && location.panel === panel.id,
  );
  const cables = house.cables.filter(({ from, to }) => from === panel.id || to === panel.id);
  const { wall, offset, height } = panel.location;
  return element(
    "aside",
    "details",
    renderBar(panel.name, actions.close),
    element("p", "id", panel.id),
    renderFacts([
      [TEXT.position, withCertainty(TEXT.onWall(wall, offset, height), panel.location.certainty)],
      [TEXT.mounting, panel.mounting && PANEL_MOUNTING_NAMES[panel.mounting]],
      [TEXT.note, panel.note],
    ]),
    button(TEXT.show, () => actions.showInRoom(panel.id)),
    renderDeviceList(house, UI.views.electrical, inside, actions),
    renderCableList(house, cables, actions),
    renderPhotos(panel.photos),
  );
}

function renderCable(house: House, cable: Cable, actions: DetailsActions): HTMLElement {
  const ends = (
    [
      [TEXT.from, cable.from],
      [TEXT.to, cable.to],
    ] as const
  ).map(([label, reference]) => {
    const panel = house.panels.find(({ id }) => id === reference);
    if (panel) return renderPanelLink(label, panel, actions);
    const device = house.devices.find(({ id }) => id === parseReference(reference).id);
    return renderDeviceList(house, label, device ? [device] : [], actions);
  });
  return element(
    "aside",
    "details",
    renderBar(UI.cable, actions.close),
    element("p", "id", cable.id),
    renderFacts([
      [TEXT.system, SYSTEM_NAMES[systemOfCable(indexDevices(house.devices), cable)]],
      [TEXT.cableType, cable.type],
      [TEXT.route, UI.certainty[cable.route?.certainty ?? "none"]],
      [TEXT.note, cable.note],
    ]),
    cable.route ? element("p", "muted", UI.safety) : undefined,
    ...ends,
    renderPhotos(cable.photos),
  );
}

function renderFacts(facts: [label: string, value: string | undefined][]): HTMLElement {
  const rows = facts
    .filter(([, value]) => value !== undefined)
    .flatMap(([label, value]) => [element("dt", "", label), element("dd", "", value)]);
  return element("dl", "facts", ...rows);
}

function describeLocation(house: House, { location }: Device): string | undefined {
  if (!location) return undefined;
  if ("panel" in location) {
    return house.panels.find((panel) => panel.id === location.panel)?.name;
  }
  if ("wall" in location) {
    const { wall, offset, height } = location;
    return withCertainty(TEXT.onWall(wall, offset, height), location.certainty);
  }
  const surface = "ceiling" in location ? TEXT.onCeiling : TEXT.onFloor;
  return withCertainty(surface, location.certainty);
}

function withCertainty(position: string, certainty: "known" | "assumed" | undefined): string {
  return certainty === "assumed" ? `${position} (${TEXT.assumed})` : position;
}

function renderChain(house: House, device: Device, actions: DetailsActions): HTMLElement {
  const devices = indexDevices(house.devices);
  const { steps, end } = traceToSupply(devices, device);
  const entries = steps.map((step) => {
    const channel = step.channel === undefined ? undefined : TEXT.channel(step.channel);
    const extra = [channel, step.device.rating].filter((text) => text !== undefined).join(", ");
    return element("li", "", deviceButton(house, step.device, extra, actions));
  });
  return element(
    "section",
    "",
    element("h3", "", TEXT.chain),
    element("ol", "chain", ...entries),
    isPowerAssumed(devices, device) ? element("p", "muted", TEXT.chainAssumed) : undefined,
    end === "supply" ? undefined : element("p", "muted", TEXT.chainOpen),
  );
}

function renderDeviceList(
  house: House,
  heading: string,
  devices: Device[],
  actions: DetailsActions,
): HTMLElement | undefined {
  if (devices.length === 0) return undefined;
  const entries = devices.map((device) =>
    element("li", "", deviceButton(house, device, "", actions)),
  );
  return element("section", "", element("h3", "", heading), element("ul", "list", ...entries));
}

function renderPanelLink(heading: string, panel: Panel, actions: DetailsActions): HTMLElement {
  const label = [panel.name, element("span", "id", panel.id)];
  const link = button(label, () => actions.select(panel.id), "entry");
  return element("section", "list", element("h3", "", heading), link);
}

/** Button that selects a device; the second line shows its id and one more fact. */
export function deviceButton(
  house: House,
  device: Device,
  extra: string,
  actions: Pick<DetailsActions, "select">,
): HTMLButtonElement {
  const secondLine: Child = element("span", "id", [device.id, extra].filter(Boolean).join(" · "));
  const node = button(
    [deviceTitle(house, device), secondLine],
    () => actions.select(device.id),
    "entry",
  );
  node.dataset.id = device.id;
  return node;
}

function renderCableList(
  house: House,
  cables: Cable[],
  actions: DetailsActions,
): HTMLElement | undefined {
  if (cables.length === 0) return undefined;
  const entries = cables.map((cable) => {
    const route = `${TEXT.route} ${UI.certainty[cable.route?.certainty ?? "none"]}`;
    const label = [titleOf(house, cable.id), element("span", "id", `${cable.id} · ${route}`)];
    return element(
      "li",
      "",
      button(label, () => actions.select(cable.id), "entry"),
    );
  });
  return element("section", "", element("h3", "", TEXT.cables), element("ul", "list", ...entries));
}

function renderPhotos(photos: string[]): HTMLElement | undefined {
  if (photos.length === 0) return undefined;
  const images = photos.map((file) => {
    const url = `/files/${file.split("/").map(encodeURIComponent).join("/")}`;
    const image = element("img", "photo");
    image.src = url;
    image.alt = file;
    const link = element("a", "", image);
    link.href = url;
    link.target = "_blank";
    return link;
  });
  return element("section", "", element("h3", "", TEXT.photos), ...images);
}
