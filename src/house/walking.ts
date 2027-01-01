/** Where a visitor can stand and walk on one storey. All positions are plan coordinates in cm. */
import {
  cutHoles,
  fromFirstCorner,
  holesInWall,
  isInside,
  pointOnWall,
  resolveOpening,
  wallsOf,
} from "./geometry.ts";
import type { ItemSpot } from "./roomItems.ts";
import type { Floor, Furniture, PlanPoint, Room } from "./schema.ts";

/** Half the width of a visitor. Narrow doors of 70 cm must still be passable. */
const BODY_RADIUS_CM = 20;
/** Smaller than the body, so that nobody can step across a thin wall. */
const MAX_STEP_CM = 10;
/** Enough to get out of a corner of two walls. */
const MAX_CORRECTIONS = 4;
const TOLERANCE_CM = 0.1;
/** Distance kept to the walls when entering a room, so that the view is not blocked. */
const ENTRY_CLEARANCE_CM = 60;
const SEARCH_GRID_CM = 20;
/** Close enough to recognise a socket, far enough to see what is around it. */
const VIEWING_DISTANCE_CM = 150;
/** Lower things such as rugs can be stood on. */
const MAX_STANDING_HEIGHT_CM = 5;

export interface Obstacle {
  start: PlanPoint;
  end: PlanPoint;
}

export interface Standpoint {
  position: PlanPoint;
  lookAt: PlanPoint;
  /** Height above the floor to look at; without it, straight ahead. */
  lookAtHeight?: number;
}

/** Walls with gaps at the doors and passages between rooms. Windows and outer doors stay closed. */
export function findObstacles(floor: Floor): Obstacle[] {
  const passable = floor.openings
    .filter((opening) => opening.type !== "window" && opening.sill === 0)
    .map((opening) => resolveOpening(floor, opening))
    .filter((opening) => opening?.farRoom !== undefined)
    .filter((opening) => opening !== undefined);

  const walls = floor.rooms.flatMap((room) =>
    wallsOf(room.corners).flatMap((wall) => {
      // Only the ground plan matters here, so a strip of 1 cm height represents the wall.
      const solidParts = cutHoles(wall.length, 1, holesInWall(passable, room.id, wall.letter));
      return solidParts.map(({ x, width }) => ({
        start: pointOnWall(wall, x),
        end: pointOnWall(wall, x + width),
      }));
    }),
  );
  const doorSides = passable.flatMap(({ near, far }) => [
    { start: near[0], end: far[0] },
    { start: near[1], end: far[1] },
  ]);
  return [...walls, ...doorSides];
}

/** Walks towards a target, slides along walls and around corners, and stops where it is too narrow. */
export function walkTowards(obstacles: Obstacle[], from: PlanPoint, to: PlanPoint): PlanPoint {
  const stepCount = Math.ceil(distanceBetween(from, to) / MAX_STEP_CM);
  let position = from;
  for (let step = 0; step < stepCount; step++) {
    const next = keepDistance(obstacles, stepTowards(position, to, MAX_STEP_CM));
    if (!next) return position;
    position = next;
  }
  return position;
}

export function stepTowards(from: PlanPoint, to: PlanPoint, maxDistance: number): PlanPoint {
  const distance = distanceBetween(from, to);
  if (distance <= maxDistance) return to;
  const share = maxDistance / distance;
  return [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
}

/** A place near the edge of the room from which most of it can be seen. */
export function findStandpoint(room: Room, furniture: Furniture[]): Standpoint {
  const walls = wallsOf(room.corners);
  const places = gridPoints(room.corners)
    .filter((point) => isInside(point, room.corners))
    .map((position) => ({ position, clearance: clearanceAt(walls, position) }))
    .sort((a, b) => b.clearance - a.clearance);
  const [middle] = places;
  if (!middle) {
    // Only possible for rooms smaller than the search grid.
    const corner = fromFirstCorner(room, [0, 0]);
    return { position: corner, lookAt: corner };
  }

  const requiredClearance = Math.min(ENTRY_CLEARANCE_CM, middle.clearance);
  const position = places
    .filter(({ clearance }) => clearance >= requiredClearance)
    .map((place) => place.position)
    .filter((place) => !furniture.some((piece) => isOnFurniture(piece, room, place)))
    .sort((a, b) => distanceBetween(b, middle.position) - distanceBetween(a, middle.position))[0];
  return { position: position ?? middle.position, lookAt: middle.position };
}

/** A free place in front of something in the room, from which it can be seen past the corners. */
export function findStandpointFacing(
  room: Room,
  furniture: Furniture[],
  { position, height, inward }: ItemSpot,
): Standpoint {
  const walls = wallsOf(room.corners);
  // Below a lamp there is no front; any place at a distance shows it.
  const distanceToIdeal = (place: PlanPoint): number =>
    inward
      ? distanceBetween(place, [
          position[0] + inward[0] * VIEWING_DISTANCE_CM,
          position[1] + inward[1] * VIEWING_DISTANCE_CM,
        ])
      : Math.abs(distanceBetween(place, position) - VIEWING_DISTANCE_CM);
  const [best] = gridPoints(room.corners)
    .filter((place) => isInside(place, room.corners))
    .filter((place) => clearanceAt(walls, place) >= BODY_RADIUS_CM)
    .filter((place) => !furniture.some((piece) => isOnFurniture(piece, room, place)))
    .filter((place) => isInSight(room, place, position))
    .sort((a, b) => distanceToIdeal(a) - distanceToIdeal(b));
  const standpoint = best ?? findStandpoint(room, furniture).position;
  return { position: standpoint, lookAt: position, lookAtHeight: height };
}

/** Whether the line between both points stays inside the room. */
function isInSight(room: Room, from: PlanPoint, to: PlanPoint): boolean {
  const stepCount = Math.floor(distanceBetween(from, to) / MAX_STEP_CM);
  return Array.from({ length: stepCount }, (_, step) =>
    stepTowards(from, to, step * MAX_STEP_CM),
  ).every((point) => isInside(point, room.corners));
}

/**
 * Pushes a position that is too close to a wall straight away from it. In a corner this has to be
 * repeated for the second wall. Returns undefined if there is no room for the visitor.
 */
function keepDistance(obstacles: Obstacle[], position: PlanPoint): PlanPoint | undefined {
  let corrected = position;
  for (let attempt = 0; attempt < MAX_CORRECTIONS; attempt++) {
    const contact = nearestContact(obstacles, corrected);
    const distance = distanceBetween(contact, corrected);
    if (distance >= BODY_RADIUS_CM - TOLERANCE_CM) return corrected;
    if (distance === 0) return undefined;
    const scale = BODY_RADIUS_CM / distance;
    corrected = [
      contact[0] + (corrected[0] - contact[0]) * scale,
      contact[1] + (corrected[1] - contact[1]) * scale,
    ];
  }
  return undefined;
}

/** The point on any wall that is closest to the position. */
function nearestContact(obstacles: Obstacle[], position: PlanPoint): PlanPoint {
  let nearest: PlanPoint = [Infinity, Infinity];
  for (const obstacle of obstacles) {
    const contact = nearestPointOn(obstacle, position);
    if (distanceBetween(contact, position) < distanceBetween(nearest, position)) nearest = contact;
  }
  return nearest;
}

function clearanceAt(obstacles: Obstacle[], point: PlanPoint): number {
  return distanceBetween(nearestContact(obstacles, point), point);
}

function nearestPointOn({ start, end }: Obstacle, point: PlanPoint): PlanPoint {
  const alongX = end[0] - start[0];
  const alongY = end[1] - start[1];
  const lengthSquared = alongX ** 2 + alongY ** 2;
  const projection = (point[0] - start[0]) * alongX + (point[1] - start[1]) * alongY;
  // 0 is the start, 1 the end; anything beyond is nearest to one of the two ends.
  const share = lengthSquared === 0 ? 0 : Math.min(Math.max(projection / lengthSquared, 0), 1);
  return [start[0] + alongX * share, start[1] + alongY * share];
}

function gridPoints(corners: PlanPoint[]): PlanPoint[] {
  const xs = corners.map(([x]) => x);
  const ys = corners.map(([, y]) => y);
  return gridSteps(xs).flatMap((x) => gridSteps(ys).map((y): PlanPoint => [x, y]));
}

function gridSteps(values: number[]): number[] {
  const min = Math.min(...values);
  const count = Math.floor((Math.max(...values) - min) / SEARCH_GRID_CM);
  return Array.from({ length: count }, (_, index) => min + (index + 0.5) * SEARCH_GRID_CM);
}

/** Turns the point into the direction of the piece, where the piece is a simple rectangle. */
function isOnFurniture(piece: Furniture, room: Room, point: PlanPoint): boolean {
  const [width, depth, height] = piece.size;
  if (piece.lift + height <= MAX_STANDING_HEIGHT_CM) return false;
  const middle = fromFirstCorner(room, piece.position);
  const angle = (piece.rotation * Math.PI) / 180;
  const x = point[0] - middle[0];
  const y = point[1] - middle[1];
  const alongWidth = x * Math.cos(angle) + y * Math.sin(angle);
  const alongDepth = y * Math.cos(angle) - x * Math.sin(angle);
  const isWithinWidth = Math.abs(alongWidth) < width / 2 + BODY_RADIUS_CM;
  const isWithinDepth = Math.abs(alongDepth) < depth / 2 + BODY_RADIUS_CM;
  return isWithinWidth && isWithinDepth;
}

export function distanceBetween(a: PlanPoint, b: PlanPoint): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/** The farthest spot in front of the visitor, up to 2.5 m away, that is still in the room. */
export function spotAhead(room: Room, { position, lookAt }: Standpoint): PlanPoint | undefined {
  const distances = [250, 225, 200, 175, 150, 125, 100, 75, 50];
  return distances
    .map((distance) => stepTowards(position, farAhead(position, lookAt), distance))
    .find((spot) => isInside(spot, room.corners));
}

/** A point in the same direction that is certainly farther away than any distance needed. */
function farAhead(position: PlanPoint, lookAt: PlanPoint): PlanPoint {
  const factor = 10_000 / distanceBetween(position, lookAt);
  return [
    position[0] + (lookAt[0] - position[0]) * factor,
    position[1] + (lookAt[1] - position[1]) * factor,
  ];
}
