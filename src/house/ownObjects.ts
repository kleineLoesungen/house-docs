/** Objects that users build from boxes and cylinders. */
import type { Furniture, ObjectPart, RoomDesign } from "./schema.ts";

type Size = Furniture["size"];

const MIN_SIZE_CM = 0.1;

export function createPart(): ObjectPart {
  return { shape: "box", position: [0, 0, 0], size: [40, 30, 40], color: "#b08a5e" };
}

/** Outer dimensions, from the left, back and lower edge of the object to its farthest parts. */
export function sizeOfParts(parts: ObjectPart[]): Size {
  const reach = (axis: 0 | 1 | 2): number =>
    Math.max(MIN_SIZE_CM, ...parts.map(({ position, size }) => position[axis] + size[axis]));
  return [reach(0), reach(1), reach(2)];
}

export function withParts(piece: Furniture, parts: ObjectPart[]): Furniture {
  return { ...piece, type: "custom", parts, size: sizeOfParts(parts) };
}

/** Changes the outer dimensions; all parts grow or shrink with them. */
export function resizeOwnObject(piece: Furniture, size: Size): Furniture {
  const parts = (piece.parts ?? []).map((part) => ({
    ...part,
    position: scale(part.position, piece.size, size, 0),
    size: scale(part.size, piece.size, size, MIN_SIZE_CM),
  }));
  return { ...piece, parts, size };
}

/** All own objects of the house, each once, so that they can be used in other rooms as well. */
export function collectOwnObjects(designs: RoomDesign[]): Furniture[] {
  const byLook = new Map<string, Furniture>();
  for (const piece of designs.flatMap((design) => design.furniture)) {
    const look = JSON.stringify([piece.name, piece.parts]);
    if (piece.type === "custom" && !byLook.has(look)) byLook.set(look, piece);
  }
  return [...byLook.values()];
}

function scale(values: Size, from: Size, to: Size, minimum: number): Size {
  const scaled = (axis: 0 | 1 | 2): number =>
    Math.max(minimum, roundToMillimetre((values[axis] * to[axis]) / from[axis]));
  return [scaled(0), scaled(1), scaled(2)];
}

export function roundToMillimetre(centimetres: number): number {
  return Math.round(centimetres * 10) / 10;
}
