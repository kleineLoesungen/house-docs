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
import type { Floor, Furniture, PlanPoint, Room } from "./schema.ts";

/** Half the width of a visitor. Narrow doors of 70 cm must still be passable. */
const BODY_RADIUS_CM = 20;
/** Smaller than the body, so that nobody can step across a thin wall. */
const MAX_STEP_CM = 10;
/** Distance kept to the walls when entering a room, so that the view is not blocked. */
const ENTRY_CLEARANCE_CM = 60;
const SEARCH_GRID_CM = 20;
/** Lower things such as rugs can be stood on. */
const MAX_STANDING_HEIGHT_CM = 5;

export interface Obstacle {
  start: PlanPoint;
  end: PlanPoint;
}

export interface Standpoint {
  position: PlanPoint;
  lookAt: PlanPoint;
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

/** Walks towards a target, slides along walls and stops where there is no way on. */
export function walkTowards(obstacles: Obstacle[], from: PlanPoint, to: PlanPoint): PlanPoint {
  const distance = distanceBetween(from, to);
  const stepCount = Math.ceil(distance / MAX_STEP_CM);
  const stepX = (to[0] - from[0]) / stepCount;
  const stepY = (to[1] - from[1]) / stepCount;
  let position = from;
  for (let step = 0; step < stepCount; step++) {
    const current = position;
    const choices: PlanPoint[] = [
      [current[0] + stepX, current[1] + stepY],
      [current[0] + stepX, current[1]],
      [current[0], current[1] + stepY],
    ];
    const next = choices.find((choice) => canMove(obstacles, current, choice));
    if (!next) return current;
    position = next;
  }
  return position;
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

function canMove(obstacles: Obstacle[], from: PlanPoint, to: PlanPoint): boolean {
  const isStandingStill = from[0] === to[0] && from[1] === to[1];
  if (isStandingStill) return false;
  const clearance = clearanceAt(obstacles, to);
  // Somebody who already stands too close may still move away from the wall.
  return clearance >= BODY_RADIUS_CM || clearance > clearanceAt(obstacles, from);
}

function clearanceAt(obstacles: Obstacle[], point: PlanPoint): number {
  return Math.min(...obstacles.map((obstacle) => distanceToObstacle(obstacle, point)));
}

function distanceToObstacle({ start, end }: Obstacle, point: PlanPoint): number {
  const alongX = end[0] - start[0];
  const alongY = end[1] - start[1];
  const lengthSquared = alongX ** 2 + alongY ** 2;
  const projection = (point[0] - start[0]) * alongX + (point[1] - start[1]) * alongY;
  // 0 is the start, 1 the end; anything beyond is nearest to one of the two ends.
  const share = lengthSquared === 0 ? 0 : Math.min(Math.max(projection / lengthSquared, 0), 1);
  return distanceBetween(point, [start[0] + alongX * share, start[1] + alongY * share]);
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

function distanceBetween(a: PlanPoint, b: PlanPoint): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}
