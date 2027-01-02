/** List of everything installed in the chosen room, with what is still to be measured. */
import type { RoomItem } from "../../house/roomItems.ts";
import { DEVICE_TYPE_NAMES, UI } from "../../texts/de.ts";
import { button, element } from "../dom.ts";

export function renderRoomItems(items: RoomItem[], select: (item: RoomItem) => void): HTMLElement {
  const rows = items.map((item) => {
    const label = [itemName(item), element("span", "id", describe(item))];
    const node = button(label, () => select(item), "entry");
    node.dataset.id = item.id;
    return element("li", "", node);
  });
  return element("ul", "list", ...rows);
}

function itemName({ name, type }: RoomItem): string {
  return name ?? (type === "panel" ? UI.details.panel : DEVICE_TYPE_NAMES[type]);
}

function describe({ id, location, mounting }: RoomItem): string {
  const facts = [id, heightText(location)];
  if (mounting === "under_plaster") facts.push(UI.underPlaster);
  if (location.certainty === "assumed") facts.push(UI.details.assumed);
  return facts.filter((fact) => fact !== undefined).join(" · ");
}

function heightText(location: RoomItem["location"]): string | undefined {
  if (!("wall" in location)) return undefined;
  return location.height === undefined ? UI.heightMissing : `${location.height} cm`;
}
