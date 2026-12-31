/** Rules for furnishing a room. Positions are centimetres from the first corner of the room. */
import { fromFirstCorner, isInside, type Wall, wallsOf } from "./geometry.ts";
import type { Finish, Furniture, FurnitureType, PlanPoint, Room, RoomDesign } from "./schema.ts";

/** A piece that comes this close to a wall is put flush against it. */
const SNAP_DISTANCE_CM = 12;
/** Steps in which positions are stored. Plans use half centimetres. */
const POSITION_STEP_CM = 0.5;

/** Usual sizes (width, depth, height) and colors for new pieces. */
const NEW_PIECES: Record<FurnitureType, { size: Furniture["size"]; color?: string }> = {
  sofa: { size: [220, 95, 80], color: "#6d7f78" },
  bed: { size: [180, 210, 55], color: "#d9d2c5" },
  table: { size: [160, 90, 75], color: "#9a7450" },
  chair: { size: [45, 50, 85], color: "#9a7450" },
  cabinet: { size: [100, 60, 200], color: "#e8e4da" },
  shelf: { size: [80, 30, 200], color: "#b08a5e" },
  tv: { size: [125, 8, 72] },
  rug: { size: [230, 160, 1], color: "#c9bfae" },
  lamp: { size: [40, 40, 160] },
  plant: { size: [50, 50, 120] },
  box: { size: [60, 60, 90], color: "#dfe3dc" },
  stairs: { size: [100, 300, 260], color: "#b08a5e" },
};

export function emptyDesign(room: string): RoomDesign {
  return { room, walls: {}, furniture: [] };
}

export function createPiece(type: FurnitureType, position: PlanPoint): Furniture {
  return { type, position, rotation: 0, lift: 0, locked: false, ...NEW_PIECES[type] };
}

/** Sets or, with undefined, removes the finish of the floor, of one wall or of all other walls. */
export function withFinish(
  design: RoomDesign,
  surface: "floor" | "default" | string,
  finish: Finish | undefined,
): RoomDesign {
  if (surface === "floor") return { ...design, floor: finish };
  const { [surface]: _previous, ...otherWalls } = design.walls;
  return { ...design, walls: finish ? { ...otherWalls, [surface]: finish } : otherWalls };
}

export function withPiece(design: RoomDesign, index: number, piece: Furniture): RoomDesign {
  return { ...design, furniture: design.furniture.with(index, piece) };
}

/**
 * Finds the place for a piece that shall stand at the target: never inside a wall,
 * and flush against a wall that is close. Returns undefined if the target is outside the room.
 */
export function placePiece(room: Room, piece: Furniture, target: PlanPoint): PlanPoint | undefined {
  let center = fromFirstCorner(room, target);
  for (const wall of wallsOf(room.corners)) center = keepInFront(wall, piece, center);
  if (!isInside(center, room.corners)) return undefined;
  const [originX, originY] = fromFirstCorner(room, [0, 0]);
  return [roundToStep(center[0] - originX), roundToStep(center[1] - originY)];
}

function keepInFront(wall: Wall, piece: Furniture, center: PlanPoint): PlanPoint {
  const fromStart: PlanPoint = [center[0] - wall.start[0], center[1] - wall.start[1]];
  const distance = dot(fromStart, wall.inward);
  const along = dot(fromStart, wall.direction);
  const halfDepth = halfExtent(piece, wall.inward);
  const halfLength = halfExtent(piece, wall.direction);

  const isBesideWall = along <= -halfLength || along >= wall.length + halfLength;
  const isBehindWall = distance <= 0;
  const isFarAway = distance - halfDepth > SNAP_DISTANCE_CM;
  if (isBesideWall || isBehindWall || isFarAway) return center;

  const correction = halfDepth - distance;
  return [center[0] + wall.inward[0] * correction, center[1] + wall.inward[1] * correction];
}

/** How far the rotated piece reaches from its centre in a direction. */
function halfExtent({ size: [width, depth], rotation }: Furniture, direction: PlanPoint): number {
  const angle = (rotation * Math.PI) / 180;
  const widthAxis: PlanPoint = [Math.cos(angle), Math.sin(angle)];
  const depthAxis: PlanPoint = [-Math.sin(angle), Math.cos(angle)];
  return (
    (width / 2) * Math.abs(dot(widthAxis, direction)) +
    (depth / 2) * Math.abs(dot(depthAxis, direction))
  );
}

function dot(a: PlanPoint, b: PlanPoint): number {
  return a[0] * b[0] + a[1] * b[1];
}

function roundToStep(value: number): number {
  return Math.round(value / POSITION_STEP_CM) * POSITION_STEP_CM;
}
