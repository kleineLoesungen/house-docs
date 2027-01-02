/** What is on and inside each wall of a room, in wall coordinates, as needed for a sketch. */
import {
  openingsInWall,
  resolveOpening,
  type Wall,
  type WallOpening,
  wallHeight,
  wallsOf,
} from "./geometry.ts";
import type { House } from "./house.ts";
import { indexDevices, parseReference } from "./power.ts";
import { listItemsInRoom, type RoomItem } from "./roomItems.ts";
import type { Cable, Floor, Room, System, WallLocation } from "./schema.ts";
import { systemOfCable } from "./system.ts";
import { TYPICAL_PANEL_HEIGHT_CM, typicalHeightOf } from "./typicalHeights.ts";

export interface WallItem {
  item: RoomItem;
  offset: number;
  /** A typical height while nobody has measured it. */
  height: number;
  isHeightKnown: boolean;
}

/** Piece of a cable: [distance from the left corner, height above the floor]. */
export interface CableRun {
  cable: Cable;
  system: System;
  isAssumed: boolean;
  from: [number, number];
  to: [number, number];
}

export interface WallSheet {
  letter: string;
  length: number;
  height: number;
  openings: WallOpening[];
  items: WallItem[];
  runs: CableRun[];
}

export interface RoomSheet {
  room: Room;
  floor: Floor;
  walls: WallSheet[];
  /** On ceiling and floor. */
  otherItems: RoomItem[];
  /** Cables that end in this room but whose path nobody knows. They are missing in the sketches. */
  cablesWithoutRoute: Cable[];
}

/** Cables up to this deep belong to the wall. Covers a thin inner wall that is slotted from behind. */
const MAX_DEPTH_CM = 13;
/** Routes are sometimes entered on the surface or slightly in front of it. */
const IN_FRONT_CM = 3;

export function describeRoom(house: House, floor: Floor, room: Room): RoomSheet {
  const items = listItemsInRoom(house, room.id);
  const walls = wallsOf(room.corners).map((wall) => describeWall(house, floor, room, wall, items));
  const ids = new Set(items.map(({ id }) => id));
  return {
    room,
    floor,
    walls,
    otherItems: items.filter(({ location }) => !("wall" in location)),
    cablesWithoutRoute: house.cables.filter(
      ({ route, from, to }) =>
        !route && [from, to].some((reference) => ids.has(parseReference(reference).id)),
    ),
  };
}

function describeWall(
  house: House,
  floor: Floor,
  room: Room,
  wall: Wall,
  items: RoomItem[],
): WallSheet {
  const resolved = floor.openings
    .map((opening) => resolveOpening(floor, opening))
    .filter((opening) => opening !== undefined);
  const height = wallHeight(floor, room, wall.letter);
  return {
    letter: wall.letter,
    length: wall.length,
    height,
    openings: openingsInWall(resolved, room.id, wall.letter),
    items: items.flatMap((item) => {
      const { location } = item;
      return "wall" in location && location.wall === wall.letter ? [placeItem(item, location)] : [];
    }),
    runs: runsInWall(house, floor, wall, height),
  };
}

function placeItem(item: RoomItem, { offset, height }: WallLocation): WallItem {
  const typical = item.type === "panel" ? TYPICAL_PANEL_HEIGHT_CM : typicalHeightOf(item.type);
  return { item, offset, height: height ?? typical, isHeightKnown: height !== undefined };
}

function runsInWall(house: House, floor: Floor, wall: Wall, height: number): CableRun[] {
  const devices = indexDevices(house.devices);
  return house.cables.flatMap((cable) => {
    const { route } = cable;
    const routeFloor = house.floors.find(({ id }) => id === route?.floor);
    if (!route || !routeFloor) return [];
    // A riser is entered on the storey where it starts and reaches into the next one.
    const lift = routeFloor.elevation - floor.elevation;
    const points = route.points.map(([x, y, above]) => toWall(wall, x, y, above + lift));
    return points.slice(1).flatMap((end, index) => {
      const run = clip(points[index] ?? end, end, wall.length, height);
      const system = systemOfCable(devices, cable);
      return run ? [{ cable, system, isAssumed: route.certainty === "assumed", ...run }] : [];
    });
  });
}

/** Seen from inside the room: along the wall, upwards, and into the wall. */
interface WallPoint {
  along: number;
  up: number;
  depth: number;
}

function toWall(wall: Wall, x: number, y: number, up: number): WallPoint {
  const [dx, dy] = [x - wall.start[0], y - wall.start[1]];
  return {
    along: dx * wall.direction[0] + dy * wall.direction[1],
    up,
    depth: -(dx * wall.inward[0] + dy * wall.inward[1]),
  };
}

/** The part of a straight piece that lies inside the wall (Liang-Barsky). */
function clip(
  start: WallPoint,
  end: WallPoint,
  length: number,
  height: number,
): Pick<CableRun, "from" | "to"> | undefined {
  const limits = [
    [start.along, end.along, 0, length],
    [start.up, end.up, 0, height],
    [start.depth, end.depth, -IN_FRONT_CM, MAX_DEPTH_CM],
  ] as const;
  let enter = 0;
  let leave = 1;
  for (const [first, last, min, max] of limits) {
    const change = last - first;
    if (change === 0) {
      if (first < min || first > max) return undefined;
      continue;
    }
    const shares = [(min - first) / change, (max - first) / change];
    enter = Math.max(enter, Math.min(...shares));
    leave = Math.min(leave, Math.max(...shares));
  }
  if (enter > leave) return undefined;
  const at = (share: number): [number, number] => [
    start.along + (end.along - start.along) * share,
    start.up + (end.up - start.up) * share,
  ];
  return { from: at(enter), to: at(leave) };
}
