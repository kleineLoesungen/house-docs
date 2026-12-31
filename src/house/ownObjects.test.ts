import assert from "node:assert/strict";
import { test } from "node:test";
import { createPiece, emptyDesign, movePiece } from "./design.ts";
import { collectOwnObjects, resizeOwnObject, sizeOfParts, withParts } from "./ownObjects.ts";
import { designFileSchema, type ObjectPart } from "./schema.ts";
import { roomWithPartition } from "./testHouse.ts";

const board: ObjectPart = {
  shape: "box",
  position: [0, 0, 20],
  size: [80, 20, 2],
  color: "#ffffff",
};
const hook: ObjectPart = {
  shape: "cylinder",
  position: [70, 5, 0],
  size: [2, 2, 20],
  color: "#000000",
};
const coatRack = withParts(createPiece("custom", [100, 100]), [board, hook]);

test("the size of an own object follows from its parts", () => {
  assert.deepEqual(coatRack.size, [80, 20, 22]);
});

test("resizing an own object resizes and moves its parts", () => {
  const wider = resizeOwnObject(coatRack, [160, 20, 22]);
  assert.deepEqual(wider.parts?.[0]?.size, [160, 20, 2]);
  assert.deepEqual(wider.parts?.[1]?.position, [140, 5, 0]);
  assert.deepEqual(sizeOfParts(wider.parts ?? []), wider.size);
});

test("an own object used in several rooms is offered once", () => {
  const designs = ["hall", "kitchen"].map((room) => ({
    ...emptyDesign(room),
    furniture: [coatRack, createPiece("chair", [0, 0])],
  }));
  assert.deepEqual(collectOwnObjects(designs), [coatRack]);
});

test("the format accepts own objects only with parts, and other furniture only without", () => {
  const accepts = (changes: object): boolean =>
    designFileSchema.safeParse({ room: "hall", furniture: [{ ...coatRack, ...changes }] }).success;
  assert.equal(accepts({}), true);
  assert.equal(accepts({ parts: undefined }), false);
  assert.equal(accepts({ type: "box" }), false);
});

test("a wall board turns its back to the wall it is moved to", () => {
  const room = roomWithPartition();
  const wallBoard = createPiece("wall_board", [0, 0]);
  const place = (x: number, y: number) => {
    const moved = movePiece(room, { ...wallBoard, size: [100, 20, 4] }, [x, y]);
    return [moved?.position, moved?.rotation];
  };
  assert.deepEqual(place(200, 50), [[200, 10], 0]);
  assert.deepEqual(place(330, 100), [[350, 100], 90]);
  assert.deepEqual(place(200, 320), [[200, 330], 180]);
});
