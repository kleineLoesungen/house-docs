/** Finds devices by name, id, type or room. */
import type { House } from "../../house/house.ts";
import type { Device } from "../../house/schema.ts";
import { DEVICE_TYPE_NAMES, UI } from "../../texts/de.ts";
import { element } from "../dom.ts";
import { deviceName, roomNameOfDevice } from "../names.ts";
import { deviceButton } from "./details.ts";

const MAX_RESULTS = 8;

export function renderSearch(house: House, select: (id: string) => void): HTMLElement {
  const input = element("input", "");
  input.type = "search";
  input.placeholder = UI.searchPlaceholder;
  input.ariaLabel = UI.search;
  const results = element("ul", "list");

  const entries = house.devices.map((device) => {
    const roomName = roomNameOfDevice(house, device) ?? "";
    const words = [device.id, deviceName(device), DEVICE_TYPE_NAMES[device.type], roomName];
    return { device, roomName, text: words.join(" ").toLowerCase() };
  });

  input.addEventListener("input", () => {
    const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return results.replaceChildren();
    const query = input.value.trim().toLowerCase();
    const found = entries
      .filter(({ text }) => words.every((word) => text.includes(word)))
      // Somebody who types a complete id wants exactly that device on top.
      .sort((a, b) => Number(isId(b.device, query)) - Number(isId(a.device, query)));
    const rows = found
      .slice(0, MAX_RESULTS)
      .map(({ device, roomName }) => element("li", "", deviceButton(device, roomName, { select })));
    const hiddenCount = found.length - rows.length;
    if (found.length === 0) rows.push(element("li", "muted", UI.noResults));
    if (hiddenCount > 0) rows.push(element("li", "muted", UI.moreResults(hiddenCount)));
    results.replaceChildren(...rows);
  });
  return element("section", "list", input, results);
}

function isId(device: Device, query: string): boolean {
  return device.id.toLowerCase() === query;
}
