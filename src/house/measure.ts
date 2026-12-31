/** Distances shown when something is clicked: how far to the corner, the ceiling, the next door. */
import {
  distanceToWall,
  findWall,
  fromFirstCorner,
  openingsInWall,
  pointOnWall,
  resolveOpening,
  type Wall,
  type WallOpening,
  wallHeight,
} from "./geometry.ts";
import type {
  CeilingOrFloorLocation,
  Floor,
  Furniture,
  PlanPoint,
  Room,
  WallLocation,
} from "./schema.ts";

/** Plan x, height above the floor, plan y. */
export type SpacePoint = [x: number, height: number, y: number];

export type DimensionName =
  | "leftCorner"
  | "rightCorner"
  | "floor"
  | "ceiling"
  | "wallTop"
  | "length"
  | "height"
  | "width"
  | "depth"
  | "wallPiece"
  /** Distances to an opening or to the wall with the letter in `wall`. */
  | "toOpening"
  | "toOpeningAbove"
  | "toWall"
  | "openingWidth"
  | "openingHeight"
  | "openingSill";

export interface Dimension {
  name: DimensionName;
  centimetres: number;
  /** Missing if the number is only listed, not drawn. */
  line?: [SpacePoint, SpacePoint];
  opening?: WallOpening["type"];
  wall?: string;
}

export interface Measurement {
  dimensions: Dimension[];
  /** Square metres without openings, for walls only. */
  area?: number;
  /** The position was estimated, so every distance is an estimate as well. */
  isEstimate: boolean;
  isHeightUnknown: boolean;
}

/** Lines to openings run a little below those to the corners, so that both can be read. */
const LINE_SPACING_CM = 14;
/** Keeps lines on the floor and ceiling off the surface. */
const SURFACE_GAP_CM = 3;
const HEIGHT_LINE_FROM_CORNER_CM = 15;
const CM2_PER_M2 = 10_000;

/** @param drawnHeight where the device is drawn; a stand-in while its real height is unknown */
export function measureOnWall(
  floor: Floor,
  room: Room,
  location: WallLocation,
  drawnHeight: number,
): Measurement | undefined {
  const wall = findWall(room, location.wall);
  if (!wall) return undefined;
  const { offset, height } = location;
  const openings = openingsOf(floor, room, wall);
  const dimensions = [
    horizontal(wall, "leftCorner", 0, offset, drawnHeight),
    horizontal(wall, "rightCorner", offset, wall.length, drawnHeight),
    ...besideOpenings(wall, openings, offset, Math.max(drawnHeight - LINE_SPACING_CM, 0)),
  ];
  if (height !== undefined) {
    const isLowWall = wallHeight(floor, room, wall.letter) < floor.height;
    const top = wallHeight(floor, room, wall.letter);
    dimensions.push(
      vertical(wall, "floor", offset, 0, height),
      vertical(wall, isLowWall ? "wallTop" : "ceiling", offset, height, top),
      ...belowOpenings(wall, openings, offset, height),
    );
  }
  return {
    dimensions: dimensions.filter(isPositive),
    isEstimate: location.certainty === "assumed",
    isHeightUnknown: height === undefined,
  };
}

/** Distances to the walls around a lamp on the ceiling or a socket in the floor. */
export function measureOnSurface(
  floor: Floor,
  room: Room,
  location: CeilingOrFloorLocation,
): Measurement {
  const isCeiling = "ceiling" in location;
  const position = fromFirstCorner(room, isCeiling ? location.ceiling : location.floor);
  const height = isCeiling ? floor.height - SURFACE_GAP_CM : SURFACE_GAP_CM;
  const directions: PlanPoint[] = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  return {
    dimensions: directions
      .flatMap((direction) => toWall(room, position, direction, 0, height))
      .filter(isPositive),
    isEstimate: location.certainty === "assumed",
    isHeightUnknown: false,
  };
}

/** Size of a wall, and along it every opening with the pieces of wall in between. */
export function measureWall(floor: Floor, room: Room, letter: string): Measurement | undefined {
  const wall = findWall(room, letter);
  if (!wall) return undefined;
  const top = wallHeight(floor, room, letter);
  const openings = openingsOf(floor, room, wall);
  const openArea = openings.reduce((sum, { width, height }) => sum + width * height, 0);
  return {
    dimensions: [
      horizontal(wall, "length", 0, wall.length, LINE_SPACING_CM),
      vertical(wall, "height", Math.min(HEIGHT_LINE_FROM_CORNER_CM, wall.length / 2), 0, top),
      ...alongOpenings(wall, openings, top / 2),
    ].filter(isPositive),
    area: (wall.length * top - openArea) / CM2_PER_M2,
    isEstimate: false,
    isHeightUnknown: false,
  };
}

/** Size of a piece of furniture and the free space from each of its sides to the wall. */
export function measurePiece(room: Room, piece: Furniture): Measurement {
  const [width, depth, height] = piece.size;
  const angle = (piece.rotation * Math.PI) / 180;
  const sideways: PlanPoint = [Math.cos(angle), Math.sin(angle)];
  const forwards: PlanPoint = [-Math.sin(angle), Math.cos(angle)];
  const position = fromFirstCorner(room, piece.position);
  const lineHeight = piece.lift + SURFACE_GAP_CM;
  return {
    dimensions: [
      { name: "width" as const, centimetres: width },
      { name: "depth" as const, centimetres: depth },
      { name: "height" as const, centimetres: height },
      ...toWall(room, position, opposite(sideways), width / 2, lineHeight),
      ...toWall(room, position, sideways, width / 2, lineHeight),
      ...toWall(room, position, opposite(forwards), depth / 2, lineHeight),
      ...toWall(room, position, forwards, depth / 2, lineHeight),
    ].filter(isPositive),
    isEstimate: false,
    isHeightUnknown: false,
  };
}

/** Sorted from left to right. */
function openingsOf(floor: Floor, room: Room, wall: Wall): WallOpening[] {
  const resolved = floor.openings
    .map((opening) => resolveOpening(floor, opening))
    .filter((opening) => opening !== undefined);
  return openingsInWall(resolved, room.id, wall.letter).toSorted((a, b) => a.x - b.x);
}

/** The nearest opening on the left and on the right of a device. */
function besideOpenings(
  wall: Wall,
  openings: WallOpening[],
  offset: number,
  height: number,
): Dimension[] {
  const left = openings.findLast(({ x, width }) => x + width <= offset);
  const right = openings.find(({ x }) => x >= offset);
  const dimensions: Dimension[] = [];
  if (left) {
    const line = horizontal(wall, "toOpening", left.x + left.width, offset, height);
    dimensions.push({ ...line, opening: left.type });
  }
  if (right) {
    const line = horizontal(wall, "toOpening", offset, right.x, height);
    dimensions.push({ ...line, opening: right.type });
  }
  return dimensions;
}

/** For a socket below a window: the space up to the window. */
function belowOpenings(
  wall: Wall,
  openings: WallOpening[],
  offset: number,
  height: number,
): Dimension[] {
  return openings
    .filter(({ x, y, width }) => x < offset && offset < x + width && y > height)
    .map(({ type, y }) => ({
      // Beside the line to the ceiling, which starts at the same point.
      ...vertical(wall, "toOpeningAbove", offset + LINE_SPACING_CM, height, y),
      opening: type,
    }));
}

function alongOpenings(wall: Wall, openings: WallOpening[], lineHeight: number): Dimension[] {
  if (openings.length === 0) return [];
  let end = 0;
  const dimensions = openings.flatMap(({ type, x, y, width, height }): Dimension[] => {
    const before = horizontal(wall, "wallPiece", end, x, lineHeight);
    end = x + width;
    const middle = x + width / 2;
    return [
      before,
      { ...horizontal(wall, "openingWidth", x, end, lineHeight), opening: type },
      { ...vertical(wall, "openingHeight", middle, y, y + height), opening: type },
      { ...vertical(wall, "openingSill", middle, 0, y), opening: type },
    ];
  });
  return [...dimensions, horizontal(wall, "wallPiece", end, wall.length, lineHeight)];
}

/** @param clearance how far the measured thing itself reaches in this direction */
function toWall(
  room: Room,
  position: PlanPoint,
  direction: PlanPoint,
  clearance: number,
  height: number,
): Dimension[] {
  const hit = distanceToWall(room, position, direction);
  if (!hit) return [];
  const at = (distance: number): SpacePoint => [
    position[0] + direction[0] * distance,
    height,
    position[1] + direction[1] * distance,
  ];
  return [
    {
      name: "toWall",
      centimetres: hit.distance - clearance,
      line: [at(clearance), at(hit.distance)],
      wall: hit.wall.letter,
    },
  ];
}

function horizontal(
  wall: Wall,
  name: DimensionName,
  from: number,
  to: number,
  height: number,
): Dimension {
  return {
    name,
    centimetres: to - from,
    line: [onWall(wall, from, height), onWall(wall, to, height)],
  };
}

function vertical(
  wall: Wall,
  name: DimensionName,
  offset: number,
  from: number,
  to: number,
): Dimension {
  return {
    name,
    centimetres: to - from,
    line: [onWall(wall, offset, from), onWall(wall, offset, to)],
  };
}

function onWall(wall: Wall, offset: number, height: number): SpacePoint {
  const [x, y] = pointOnWall(wall, offset);
  return [x, height, y];
}

function opposite([x, y]: PlanPoint): PlanPoint {
  return [-x, -y];
}

/** Leaves out distances of zero, for example of a cabinet that touches the wall. */
function isPositive({ centimetres }: Dimension): boolean {
  return centimetres > 0.05;
}
