import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cutHoles,
  findWall,
  holesInWall,
  isInside,
  pointOnWall,
  resolveOpening,
  signedDoubleArea,
} from "./geometry.ts";
import type { Opening, PlanPoint } from "./schema.ts";
import { testFloor } from "./testHouse.ts";

const [leftRoom] = testFloor().rooms;
assert(leftRoom);

function door(changes: Partial<Opening> = {}): Opening {
  const size = { offset: 100, width: 80, height: 200, sill: 0 };
  return { id: "door", type: "door", room: "left", wall: "B", ...size, ...changes };
}

test("wall offsets start at the left corner for somebody facing the wall", () => {
  // Wall C is at the bottom of the plan. Facing it, the left hand points to the right of the plan.
  const wall = findWall(leftRoom, "C");
  assert(wall);
  assert.deepEqual(pointOnWall(wall, 60), [330, 370]);
  assert.deepEqual(wall.inward.map(Math.round), [-0, -1]);
});

test("corner order is recognised", () => {
  assert(signedDoubleArea(leftRoom.corners) > 0);
  assert(signedDoubleArea(leftRoom.corners.toReversed()) < 0);
});

test("a point in the notch of an L-shaped room is outside", () => {
  const corners: PlanPoint[] = [
    [0, 0],
    [200, 0],
    [200, 100],
    [100, 100],
    [100, 200],
    [0, 200],
  ];
  assert.equal(isInside([50, 150], corners), true);
  assert.equal(isInside([150, 150], corners), false);
});

test("a door between two rooms appears in both walls", () => {
  const resolved = resolveOpening(testFloor(), door());
  assert(resolved);
  assert.deepEqual(resolved.farRoom, { roomId: "right", letter: "D", offset: 160 });
  const expected = { y: 0, width: 80, height: 200 };
  assert.deepEqual(holesInWall([resolved], "left", "B"), [{ x: 100, ...expected }]);
  assert.deepEqual(holesInWall([resolved], "right", "D"), [{ x: 160, ...expected }]);
  assert.deepEqual(holesInWall([resolved], "right", "A"), []);
});

test("an opening in an outer wall ends at the outline of the house", () => {
  const resolved = resolveOpening(testFloor(), door({ wall: "A" }));
  assert(resolved);
  assert.equal(resolved.farRoom, undefined);
  assert.deepEqual(resolved.far, [
    [130, 0],
    [210, 0],
  ]);
});

test("an opening with nothing behind it is not resolved", () => {
  const farAwayOutline: PlanPoint[] = [
    [-500, -500],
    [1500, -500],
    [1500, 1500],
    [-500, 1500],
  ];
  const floor = testFloor({ outline: farAwayOutline });
  assert.equal(resolveOpening(floor, door({ wall: "A" })), undefined);
});

test("cutting a door leaves the wall beside and above it", () => {
  const parts = cutHoles(300, 250, [{ x: 100, y: 0, width: 100, height: 200 }]);
  const area = parts.reduce((sum, part) => sum + part.width * part.height, 0);
  assert.equal(area, 300 * 250 - 100 * 200);
});
