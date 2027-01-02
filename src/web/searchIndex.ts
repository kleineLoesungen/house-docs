/** Finds rooms, panels and devices by id, name, type or room. */
import { findRoom, type House, roomIdOfDevice } from "../house/house.ts";
import { compareIds } from "../house/roomItems.ts";
import { DEVICE_TYPE_NAMES, UI } from "../texts/de.ts";
import { deviceName } from "../texts/names.ts";

export interface SearchEntry {
  kind: "room" | "device" | "panel";
  id: string;
  name: string;
  /** Where it is: the room, or the storey of a room. */
  place: string;
  /** Lower case text that the search words are compared with. */
  text: string;
}

export function buildSearchIndex(house: House): SearchEntry[] {
  const roomName = (roomId: string | undefined): string =>
    (roomId && findRoom(house, roomId)?.room.name) ?? "";

  const rooms = house.floors.flatMap((floor) =>
    floor.rooms.map(({ id, name }) => createEntry("room", id, name, floor.name, UI.details.room)),
  );
  const panels = house.panels.map(({ id, name, location }) =>
    createEntry("panel", id, name, roomName(location.room), UI.details.panel),
  );
  const devices = house.devices.map((device) =>
    createEntry(
      "device",
      device.id,
      deviceName(device),
      roomName(roomIdOfDevice(house, device)),
      DEVICE_TYPE_NAMES[device.type],
    ),
  );
  return [...rooms, ...panels, ...devices];
}

/** Every word has to occur. Ids that match the query come first. */
export function search(index: SearchEntry[], input: string): SearchEntry[] {
  const query = input.trim().toLowerCase();
  const words = query.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return index
    .filter(({ text }) => words.every((word) => text.includes(word)))
    .sort((a, b) => rankOf(a, query) - rankOf(b, query) || compareIds(a.id, b.id));
}

function createEntry(
  kind: SearchEntry["kind"],
  id: string,
  name: string,
  place: string,
  typeName: string,
): SearchEntry {
  return { kind, id, name, place, text: [id, name, place, typeName].join(" ").toLowerCase() };
}

function rankOf({ kind, id, name }: SearchEntry, query: string): number {
  const lowerId = id.toLowerCase();
  const lowerName = name.toLowerCase();
  // Breakers are often named after the room they feed; whoever types that name means the room.
  if (kind === "room" && lowerName === query) return 0;
  if (lowerId === query || lowerName === query) return 1;
  if (kind === "room" && lowerName.startsWith(query)) return 2;
  return lowerId.startsWith(query) ? 3 : 4;
}
