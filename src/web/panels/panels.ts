/** Panels as they look when the door is open, and below them each circuit with its consumers. */
import type { House } from "../../house/house.ts";
import { fedBy, findCircuit, indexDevices, OVERCURRENT_PROTECTION } from "../../house/power.ts";
import type { Device, Panel, PanelLocation } from "../../house/schema.ts";
import { UI } from "../../texts/de.ts";
import { button, element } from "../dom.ts";
import { deviceName, deviceTitle } from "../names.ts";
import { deviceButton } from "./details.ts";

const MIN_MODULES_PER_RAIL = 12;

type MountedDevice = Device & { location: PanelLocation };

export function renderPanels(
  house: House,
  selectedId: string | undefined,
  select: (id: string) => void,
): HTMLElement {
  const sections = panelsInReadingOrder(house).map((panel) => ({
    panel,
    node: renderPanel(house, panel, selectedId, select),
  }));
  const jumpButtons = sections.map(({ panel, node }) =>
    button(panel.name, () => node.scrollIntoView({ behavior: "smooth" })),
  );
  return element(
    "div",
    "page",
    element("nav", "group", ...jumpButtons),
    ...sections.map(({ node }) => node),
  );
}

/** Panels with breakers first, then other cabinets, then the room panels. */
function panelsInReadingOrder(house: House): Panel[] {
  const rank = (panel: Panel): number => {
    const mounted = mountedIn(house, panel);
    if (mounted.some((device) => OVERCURRENT_PROTECTION.has(device.type))) return 0;
    return mounted.every(isTerminal) ? 2 : 1;
  };
  return house.panels.toSorted((a, b) => rank(a) - rank(b));
}

function mountedIn(house: House, panel: Panel): MountedDevice[] {
  return house.devices.filter(isMounted).filter((device) => device.location.panel === panel.id);
}

function renderPanel(
  house: House,
  panel: Panel,
  selectedId: string | undefined,
  select: (id: string) => void,
): HTMLElement {
  const mounted = mountedIn(house, panel);
  const title = button(panel.name, () => select(panel.id));
  return element(
    "section",
    "panel",
    element("h2", "", title),
    ...renderRails(
      house,
      mounted.filter((device) => !isTerminal(device)),
      selectedId,
      select,
    ),
    renderCircuits(house, panel, mounted, select),
    renderTerminals(house, mounted, select),
  );
}

function isMounted(device: Device): device is MountedDevice {
  return device.location !== undefined && "panel" in device.location;
}

function renderRails(
  house: House,
  mounted: MountedDevice[],
  selectedId: string | undefined,
  select: (id: string) => void,
): HTMLElement[] {
  const placed = mounted.filter(({ location }) => location.rail && location.slot);
  const unplaced = mounted.filter((device) => !placed.includes(device));
  const ends = placed.map(({ location }) => (location.slot ?? 1) + location.modules - 1);
  const moduleCount = Math.max(MIN_MODULES_PER_RAIL, ...ends);

  const railNumbers = [...new Set(placed.map(({ location }) => location.rail ?? 0))].sort(
    (a, b) => a - b,
  );
  const rails = railNumbers.map((railNumber) => {
    const modules = placed
      .filter(({ location }) => location.rail === railNumber)
      .map((device) => renderModule(house, device, device.id === selectedId, select));
    const rail = element("div", "rail", ...modules);
    rail.style.gridTemplateColumns = `repeat(${moduleCount}, 1fr)`;
    rail.ariaLabel = UI.rail(railNumber);
    rail.role = "group";
    return element("div", "rail-scroll", rail);
  });
  if (unplaced.length === 0) return rails;

  const rest = unplaced.map((device) => deviceButton(house, device, "", { select }));
  return [...rails, element("div", "group", element("span", "muted", UI.notPlaced), ...rest)];
}

function renderModule(
  house: House,
  device: MountedDevice,
  isSelected: boolean,
  select: (id: string) => void,
): HTMLElement {
  const label = [
    element("span", "", deviceName(device)),
    element("span", "", device.rating ?? "", " ", element("span", "id", device.id)),
  ];
  const className = isSelected ? "module is-selected" : "module";
  const node = button(label, () => select(device.id), className);
  node.title = deviceTitle(house, device);
  node.dataset.type = device.type;
  node.style.gridColumn = `${device.location.slot} / span ${device.location.modules}`;
  node.style.gridRow = "1";
  return node;
}

/** Every breaker with the consumers it protects. */
function renderCircuits(
  house: House,
  panel: Panel,
  mounted: MountedDevice[],
  select: (id: string) => void,
): HTMLElement | undefined {
  const devices = indexDevices(house.devices);
  const cards = mounted
    .filter((device) => OVERCURRENT_PROTECTION.has(device.type))
    .map((breaker) => {
      const consumers = house.devices.filter((device) => {
        const isInThisPanel = isMounted(device) && device.location.panel === panel.id;
        const isInCircuit = findCircuit(devices, device)?.id === breaker.id;
        return !isInThisPanel && device.type !== "terminal" && isInCircuit;
      });
      return renderSourceCard(house, breaker, consumers, select);
    });
  return renderCards(UI.circuitsHeading, cards);
}

/** Every terminal of a room panel with what is connected behind it. */
function renderTerminals(
  house: House,
  mounted: MountedDevice[],
  select: (id: string) => void,
): HTMLElement | undefined {
  const cards = mounted.filter(isTerminal).map((terminal) => {
    const consumers = fedBy(house.devices, terminal.id).filter((device) => !isTerminal(device));
    return renderSourceCard(house, terminal, consumers, select);
  });
  return renderCards(UI.terminalsHeading, cards);
}

function isTerminal(device: Device): boolean {
  return device.type === "terminal";
}

function renderCards(heading: string, cards: HTMLElement[]): HTMLElement | undefined {
  if (cards.length === 0) return undefined;
  return element("div", "", element("h3", "", heading), element("div", "circuits", ...cards));
}

/** A breaker or terminal and the consumers behind it. */
function renderSourceCard(
  house: House,
  source: Device,
  consumers: Device[],
  select: (id: string) => void,
): HTMLElement {
  const entries = consumers.map((device) =>
    element("li", "", deviceButton(house, device, "", { select })),
  );
  const summary = consumers.length === 0 ? UI.circuitEmpty : UI.deviceCount(consumers.length);
  const origin = source.power_from ?? (isTerminal(source) ? UI.withoutPower : "");
  return element(
    "article",
    "circuit",
    deviceButton(house, source, source.rating ?? origin, { select }),
    element("p", "muted", summary),
    element("ul", "list", ...entries),
  );
}
