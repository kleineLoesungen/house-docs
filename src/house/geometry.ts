/**
 * Plan geometry in centimetres.
 *
 * Rooms are entered with their clear inner dimensions, corners clockwise as seen on the plan.
 * Wall A runs from the first to the second corner, wall B from the second to the third, and so on.
 * Because of the clockwise order, somebody standing in the room and facing a wall
 * sees its start on the left. That is why offsets are "from the left corner".
 */
import type { Floor, LowWall, Opening, PlanPoint, Room } from "./schema.ts";

/** Larger gaps between two rooms are not treated as one wall. */
const MAX_WALL_THICKNESS_CM = 100;
const PARALLEL_TOLERANCE = 0.01;
const LETTER_A = "A".charCodeAt(0);

export interface Wall {
  letter: string;
  start: PlanPoint;
  end: PlanPoint;
  length: number;
  /** Unit vector from start to end. */
  direction: PlanPoint;
  /** Unit vector pointing into the room. */
  inward: PlanPoint;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** An opening with its two sides: the wall it was entered on and the surface behind it. */
export interface ResolvedOpening {
  opening: Opening;
  near: [PlanPoint, PlanPoint];
  far: [PlanPoint, PlanPoint];
  /** Set when there is a room behind the opening; missing for openings to the outside. */
  farRoom?: { roomId: string; letter: string; offset: number };
}

/** Twice the signed area; positive when the corners run clockwise on the plan. */
export function signedDoubleArea(corners: PlanPoint[]): number {
  let sum = 0;
  corners.forEach(([x, y], index) => {
    const [nextX, nextY] = cornerAt(corners, index + 1);
    sum += x * nextY - nextX * y;
  });
  return sum;
}

/** All walls of a closed outline, lettered from A. */
export function wallsOf(corners: PlanPoint[]): Wall[] {
  return corners.map((start, index) =>
    createWall(String.fromCharCode(LETTER_A + index), start, cornerAt(corners, index + 1)),
  );
}

function createWall(letter: string, start: PlanPoint, end: PlanPoint): Wall {
  const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
  const direction: PlanPoint = [(end[0] - start[0]) / length, (end[1] - start[1]) / length];
  return { letter, start, end, length, direction, inward: [-direction[1], direction[0]] };
}

export function findWall(room: Room, letter: string): Wall | undefined {
  return wallsOf(room.corners).find((wall) => wall.letter === letter);
}

/** Height of a wall: that of the storey, unless it is listed as a low wall. */
export function wallHeight(floor: Floor, room: Room, letter: string): number {
  const lowWall = room.low_walls.find(({ walls }) => walls.includes(letter));
  return lowWall?.height ?? floor.height;
}

/** True if each side of the low wall starts where the previous one ends. */
export function isConnected(room: Room, { walls }: LowWall): boolean {
  const letters = wallsOf(room.corners).map((wall) => wall.letter);
  return walls.every((letter, index) => {
    const next = walls[index + 1];
    if (!letters.includes(letter)) return false;
    return (
      next === undefined || letters.at((letters.indexOf(letter) + 1) % letters.length) === next
    );
  });
}

/**
 * Outline of a low wall seen from above. The side without a letter closes it,
 * because that is where it meets a full wall.
 */
export function lowWallOutline(room: Room, { walls }: LowWall): PlanPoint[] {
  const sides = walls.map((letter) => findWall(room, letter)).filter((wall) => wall !== undefined);
  const lastSide = sides.at(-1);
  return lastSide ? [...sides.map((side) => side.start), lastSide.end] : [];
}

/**
 * The piece of full wall that a low wall is attached to. It is visible above the low wall.
 * It continues the wall before the low wall and therefore carries that letter.
 */
export function wallBehindLowWall(room: Room, lowWall: LowWall): Wall | undefined {
  const outline = lowWallOutline(room, lowWall);
  const [start] = outline;
  const end = outline.at(-1);
  if (!start || !end) return undefined;
  const wallBefore = wallsOf(room.corners).find((wall) => isSamePoint(wall.end, start));
  return wallBefore && createWall(wallBefore.letter, start, end);
}

/** Outline of the room at ceiling height, where it extends above its low walls. */
export function outlineAtCeiling(room: Room): PlanPoint[] {
  // Every corner between two sides of the same low wall disappears.
  const lettersAfterFirst = room.low_walls.flatMap(({ walls }) => walls.slice(1));
  return wallsOf(room.corners)
    .filter((wall) => !lettersAfterFirst.includes(wall.letter))
    .map((wall) => wall.start);
}

/** Point on a wall, measured from its left corner. */
export function pointOnWall(wall: Wall, offset: number): PlanPoint {
  return [wall.start[0] + wall.direction[0] * offset, wall.start[1] + wall.direction[1] * offset];
}

/** The first wall that is reached from a point inside the room in a direction (unit vector). */
export function distanceToWall(
  room: Room,
  point: PlanPoint,
  direction: PlanPoint,
): { wall: Wall; distance: number } | undefined {
  return wallsOf(room.corners)
    .flatMap((wall) => {
      // Speed at which the ray approaches the wall; not positive if it moves away or alongside.
      const approach = -dot(direction, wall.inward);
      if (approach < PARALLEL_TOLERANCE) return [];
      const fromStart: PlanPoint = [point[0] - wall.start[0], point[1] - wall.start[1]];
      const distance = dot(fromStart, wall.inward) / approach;
      const offset = dot(fromStart, wall.direction) + dot(direction, wall.direction) * distance;
      const isHit = distance >= 0 && offset >= 0 && offset <= wall.length;
      return isHit ? [{ wall, distance }] : [];
    })
    .sort((a, b) => a.distance - b.distance)[0];
}

/** Converts a position measured from the first corner of a room into plan coordinates. */
export function fromFirstCorner(room: Room, [x, y]: PlanPoint): PlanPoint {
  const [originX, originY] = cornerAt(room.corners, 0);
  return [originX + x, originY + y];
}

/** Even-odd rule: a point is inside if a ray to the right crosses the outline an odd number of times. */
export function isInside([x, y]: PlanPoint, corners: PlanPoint[]): boolean {
  let isCurrentlyInside = false;
  for (const { start, end } of wallsOf(corners)) {
    const crossesHeight = start[1] > y !== end[1] > y;
    if (!crossesHeight) continue;
    const crossingX = start[0] + ((y - start[1]) / (end[1] - start[1])) * (end[0] - start[0]);
    if (x < crossingX) isCurrentlyInside = !isCurrentlyInside;
  }
  return isCurrentlyInside;
}

/**
 * Finds the surface on the other side of an opening: a neighbouring room or the outside of the house.
 * Returns undefined if the wall is missing or nothing lies behind it within the maximum thickness.
 */
export function resolveOpening(floor: Floor, opening: Opening): ResolvedOpening | undefined {
  const room = floor.rooms.find((candidate) => candidate.id === opening.room);
  const wall = room && findWall(room, opening.wall);
  if (!wall) return undefined;

  const near: [PlanPoint, PlanPoint] = [
    pointOnWall(wall, opening.offset),
    pointOnWall(wall, opening.offset + opening.width),
  ];
  const outward: PlanPoint = [-wall.inward[0], -wall.inward[1]];
  const middle = pointOnWall(wall, opening.offset + opening.width / 2);
  const nearest = surfacesOf(floor)
    .filter((surface) => surface.roomId !== opening.room)
    .map((surface) => ({ ...surface, thickness: gapTo(surface.wall, middle, outward) }))
    .filter((surface) => surface.thickness !== undefined)
    .sort((a, b) => Number(a.thickness) - Number(b.thickness))[0];
  if (nearest?.thickness === undefined) return undefined;

  const farStart = move(near[0], outward, nearest.thickness);
  const farEnd = move(near[1], outward, nearest.thickness);
  if (nearest.roomId === undefined) return { opening, near, far: [farStart, farEnd] };

  const offset = Math.min(offsetOn(nearest.wall, farStart), offsetOn(nearest.wall, farEnd));
  const farRoom = { roomId: nearest.roomId, letter: nearest.wall.letter, offset };
  return { opening, near, far: [farStart, farEnd], farRoom };
}

/** Holes in one wall of a room, see `openingsInWall`. */
export function holesInWall(resolved: ResolvedOpening[], roomId: string, letter: string): Rect[] {
  return openingsInWall(resolved, roomId, letter).map(({ type: _type, ...hole }) => hole);
}

export interface WallOpening extends Rect {
  type: Opening["type"];
}

/** Openings in one wall of a room, including doors that were entered on the neighbouring room. */
export function openingsInWall(
  resolved: ResolvedOpening[],
  roomId: string,
  letter: string,
): WallOpening[] {
  return resolved.flatMap(({ opening, farRoom }) => {
    const { type, sill, width, height } = opening;
    const size = { type, y: sill, width, height };
    if (opening.room === roomId && opening.wall === letter) return [{ x: opening.offset, ...size }];
    if (farRoom?.roomId === roomId && farRoom.letter === letter) {
      return [{ x: farRoom.offset, ...size }];
    }
    return [];
  });
}

/**
 * Splits a wall into rectangles that leave the holes open.
 * Example: 300 x 250 with a door 100 x 200 in the middle gives left, right and above the door.
 */
export function cutHoles(width: number, height: number, holes: Rect[]): Rect[] {
  const columns = sortedCuts(
    width,
    holes.flatMap((hole) => [hole.x, hole.x + hole.width]),
  );
  const rows = sortedCuts(
    height,
    holes.flatMap((hole) => [hole.y, hole.y + hole.height]),
  );
  const cells = spans(columns).flatMap(([x, right]) =>
    spans(rows).map(([y, top]) => ({ x, y, width: right - x, height: top - y })),
  );
  return cells.filter((cell) => !holes.some((hole) => covers(hole, cell)));
}

function cornerAt(corners: PlanPoint[], index: number): PlanPoint {
  const corner = corners[index % corners.length];
  if (!corner) throw new Error("An outline needs at least one corner");
  return corner;
}

function surfacesOf(floor: Floor): { roomId?: string; wall: Wall }[] {
  const roomWalls = floor.rooms.flatMap((room) =>
    wallsOf(room.corners).map((wall) => ({ roomId: room.id, wall })),
  );
  return [...roomWalls, ...wallsOf(floor.outline).map((wall) => ({ wall }))];
}

/** Distance from a point to a parallel wall in the given direction, if the wall is hit. */
function gapTo(wall: Wall, point: PlanPoint, direction: PlanPoint): number | undefined {
  const isParallel = Math.abs(dot(wall.direction, direction)) < PARALLEL_TOLERANCE;
  if (!isParallel) return undefined;
  const toStart: PlanPoint = [wall.start[0] - point[0], wall.start[1] - point[1]];
  const gap = dot(toStart, direction);
  const offset = offsetOn(wall, point);
  const isHit = gap > 0 && gap <= MAX_WALL_THICKNESS_CM && offset >= 0 && offset <= wall.length;
  return isHit ? gap : undefined;
}

function offsetOn(wall: Wall, point: PlanPoint): number {
  return dot([point[0] - wall.start[0], point[1] - wall.start[1]], wall.direction);
}

function move(point: PlanPoint, direction: PlanPoint, by: number): PlanPoint {
  return [point[0] + direction[0] * by, point[1] + direction[1] * by];
}

function isSamePoint(a: PlanPoint, b: PlanPoint): boolean {
  return a[0] === b[0] && a[1] === b[1];
}

function dot(a: PlanPoint, b: PlanPoint): number {
  return a[0] * b[0] + a[1] * b[1];
}

function sortedCuts(size: number, cuts: number[]): number[] {
  const withinSize = cuts.filter((cut) => cut > 0 && cut < size);
  return [...new Set([0, ...withinSize, size])].sort((a, b) => a - b);
}

/** [0, 100, 300] becomes [[0, 100], [100, 300]]. */
function spans(cuts: number[]): [number, number][] {
  return cuts.slice(1).map((cut, index) => [cuts[index] ?? 0, cut]);
}

function covers(hole: Rect, cell: Rect): boolean {
  const middleX = cell.x + cell.width / 2;
  const middleY = cell.y + cell.height / 2;
  const isWithinWidth = middleX > hole.x && middleX < hole.x + hole.width;
  const isWithinHeight = middleY > hole.y && middleY < hole.y + hole.height;
  return isWithinWidth && isWithinHeight;
}
