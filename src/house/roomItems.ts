/** What is installed in a room: its panels and the devices on its walls, ceiling and floor. */
import { findWall, fromFirstCorner, pointOnWall } from "./geometry.ts";
import type { House } from "./house.ts";
import type {
  CeilingOrFloorLocation,
  Device,
  DeviceType,
  Floor,
  Mounting,
  Panel,
  PlanPoint,
  Room,
  WallLocation,
} from "./schema.ts";
import { TYPICAL_PANEL_HEIGHT_CM, typicalHeightOf } from "./typicalHeights.ts";

export interface RoomItem {
  id: string;
  /** Panels have a name of their own, devices may be named after their type. */
  name?: string;
  type: "panel" | DeviceType;
  mounting?: Mounting;
  location: WallLocation | CeilingOrFloorLocation;
}

export interface ItemSpot {
  position: PlanPoint;
  height: number;
  /** Direction from the wall into the room; missing on ceiling and floor. */
  inward?: PlanPoint;
}

/** What people look for most often comes first, everything else after it. */
const TYPE_ORDER: RoomItem["type"][] = [
  "panel",
  "socket",
  "data_socket",
  "switch",
  "light",
  "shutter",
];

export function listItemsInRoom(house: House, roomId: string): RoomItem[] {
  return [...house.panels, ...house.devices]
    .map(toRoomItem)
    .filter((item) => item?.location.room === roomId)
    .filter((item) => item !== undefined)
    .sort((a, b) => rankOf(a) - rankOf(b) || compareIds(a.id, b.id));
}

/** @returns undefined for cables and for devices without a place of their own in a room */
export function findRoomItem(house: House, id: string): RoomItem | undefined {
  const found = [...house.panels, ...house.devices].find((candidate) => candidate.id === id);
  return found && toRoomItem(found);
}

/** The item itself, or the panel it is mounted in, because that is where it is found in the room. */
export function findItemOrItsPanel(house: House, id: string): RoomItem | undefined {
  const location = house.devices.find((device) => device.id === id)?.location;
  return findRoomItem(house, location && "panel" in location ? location.panel : id);
}

/** @returns undefined if the wall does not exist */
export function spotOf(floor: Floor, room: Room, item: RoomItem): ItemSpot | undefined {
  const { location, type } = item;
  if ("ceiling" in location) {
    return { position: fromFirstCorner(room, location.ceiling), height: floor.height };
  }
  if ("floor" in location) return { position: fromFirstCorner(room, location.floor), height: 0 };

  const wall = findWall(room, location.wall);
  const typicalHeight = type === "panel" ? TYPICAL_PANEL_HEIGHT_CM : typicalHeightOf(type);
  return (
    wall && {
      position: pointOnWall(wall, location.offset),
      height: location.height ?? typicalHeight,
      inward: wall.inward,
    }
  );
}

/** S9 comes before S10. */
export function compareIds(a: string, b: string): number {
  return a.localeCompare(b, "de", { numeric: true });
}

function toRoomItem(source: Panel | Device): RoomItem | undefined {
  const { id, name, location, mounting } = source;
  if (!location || "panel" in location) return undefined;
  return { id, name, type: "type" in source ? source.type : "panel", mounting, location };
}

function rankOf({ type }: RoomItem): number {
  const rank = TYPE_ORDER.indexOf(type);
  return rank === -1 ? TYPE_ORDER.length : rank;
}
