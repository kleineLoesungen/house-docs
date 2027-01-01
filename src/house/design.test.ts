import assert from "node:assert/strict";
import { test } from "node:test";
import { createPiece, emptyDesign, placePiece, withFinish } from "./design.ts";
import type { Finish, Furniture } from "./schema.ts";
import { roomWithPartition } from "./testHouse.ts";

/** 360 x 340 cm. A partition 100 cm long and 10 cm thick starts at the left wall at 170 to 180 cm. */
const room = roomWithPartition();
const white: Finish = { type: "paint", color: "#ffffff" };

function cabinet(changes: Partial<Furniture> = {}): Furniture {
  return { ...createPiece("cabinet", [0, 0]), size: [100, 60, 200], ...changes };
}

test("a piece in the middle of the room stays where it is put", () => {
  assert.deepEqual(placePiece(room, cabinet(), [200, 90]), [200, 90]);
});

test("a piece close to a wall is put flush against it", () => {
  assert.deepEqual(placePiece(room, cabinet(), [200, 40]), [200, 30]);
});

test("a piece never reaches into a wall, also in a corner", () => {
  assert.deepEqual(placePiece(room, cabinet(), [5, 5]), [50, 30]);
});

test("the rotation decides which side touches the wall", () => {
  assert.deepEqual(placePiece(room, cabinet({ rotation: 90 }), [10, 90]), [30, 90]);
});

test("a partition is respected on both sides", () => {
  assert.deepEqual(placePiece(room, cabinet(), [50, 145]), [50, 140]);
  assert.deepEqual(placePiece(room, cabinet(), [50, 200]), [50, 210]);
});

test("a target outside of the room is refused", () => {
  assert.equal(placePiece(room, cabinet(), [900, 90]), undefined);
});

test("removing the finish of a wall makes it follow the other walls again", () => {
  const painted = withFinish(emptyDesign("left"), "B", white);
  assert.deepEqual(painted.walls, { B: white });
  assert.deepEqual(withFinish(painted, "B", undefined).walls, {});
});

test("a new drywall reaches up to the ceiling, other furniture keeps its usual height", () => {
  assert.deepEqual(createPiece("drywall", [0, 0], 259).size, [150, 10, 259]);
  assert.deepEqual(createPiece("cabinet", [0, 0], 259).size, [100, 60, 200]);
});
