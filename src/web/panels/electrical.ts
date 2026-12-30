/** Panels as they look when the door is open, and below them each circuit with its consumers. */
import type { House } from "../../house/house.ts";
import { findCircuit, indexDevices, OVERCURRENT_PROTECTION } from "../../house/power.ts";
import type { Device, Panel, PanelLocation } from "../../house/schema.ts";
import { UI } from "../../texts/de.ts";
import { button, element } from "../dom.ts";
import { deviceName, roomNameOfDevice } from "../names.ts";
import { deviceButton } from "./details.ts";

const MIN_MODULES_PER_RAIL = 12;

type MountedDevice = Device & { location: PanelLocation };

export function renderElectrical(
  house: House,
  selectedId: string | undefined,
  select: (id: string) => void,
): HTMLElement {
  const sections = house.panels.map((panel) => {
    const mounted = house.devices
      .filter(isMounted)
      .filter((device) => device.location.panel === panel.id);
    return element(
      "section",
      "panel",
      element(
        "h2",
        "",
        button(panel.name, () => select(panel.id)),
      ),
      ...renderRails(mounted, selectedId, select),
      element("h3", "", UI.circuitsHeading),
      renderCircuits(house, panel, mounted, select),
    );
  });
  return element("div", "page", ...sections);
}

function isMounted(device: Device): device is MountedDevice {
  return device.location !== undefined && "panel" in device.location;
}

function renderRails(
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
      .map((device) => renderModule(device, device.id === selectedId, select));
    const rail = element("div", "rail", ...modules);
    rail.style.gridTemplateColumns = `repeat(${moduleCount}, 1fr)`;
    rail.ariaLabel = UI.rail(railNumber);
    rail.role = "group";
    return element("div", "rail-scroll", rail);
  });
  if (unplaced.length === 0) return rails;

  const rest = unplaced.map((device) => deviceButton(device, "", { select }));
  return [...rails, element("div", "group", element("span", "muted", UI.notPlaced), ...rest)];
}

function renderModule(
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
  node.dataset.type = device.type;
  node.style.gridColumn = `${device.location.slot} / span ${device.location.modules}`;
  node.style.gridRow = "1";
  return node;
}

function renderCircuits(
  house: House,
  panel: Panel,
  mounted: MountedDevice[],
  select: (id: string) => void,
): HTMLElement {
  const devices = indexDevices(house.devices);
  const circuits = mounted
    .filter((device) => OVERCURRENT_PROTECTION.has(device.type))
    .map((breaker) => {
      const consumers = house.devices.filter((device) => {
        const isInThisPanel = isMounted(device) && device.location.panel === panel.id;
        return !isInThisPanel && findCircuit(devices, device)?.id === breaker.id;
      });
      const entries = consumers.map((device) =>
        element("li", "", deviceButton(device, roomNameOfDevice(house, device) ?? "", { select })),
      );
      const summary = consumers.length === 0 ? UI.circuitEmpty : UI.deviceCount(consumers.length);
      return element(
        "article",
        "circuit",
        deviceButton(breaker, breaker.rating ?? "", { select }),
        element("p", "muted", summary),
        element("ul", "list", ...entries),
      );
    });
  return element("div", "circuits", ...circuits);
}
