import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cutHoles,
  findWall,
  holesInWall,
  isInside,
  lowWallOutline,
  outlineAtCeiling,
  pointOnWall,
  resolveOpening,
  signedDoubleArea,
  wallBehindLowWall,
  wallHeight,
} from "./geometry.ts";
import type { Opening, PlanPoint } from "./schema.ts";
import { roomWithPartition, testFloor } from "./testHouse.ts";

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

test("only the sides of a low wall are lower than the storey", () => {
  const room = roomWithPartition();
  assert.equal(wallHeight(testFloor(), room, "F"), 200);
  assert.equal(wallHeight(testFloor(), room, "A"), 250);
});

test("above a low wall the room reaches up to the full wall behind it", () => {
  const room = roomWithPartition();
  const [lowWall] = room.low_walls;
  assert(lowWall);
  assert.deepEqual(lowWallOutline(room, lowWall), [
    [30, 210],
    [130, 210],
    [130, 200],
    [30, 200],
  ]);
  const partitionArea = 100 * 10;
  const areaAboveFloor = signedDoubleArea(room.corners) / 2;
  assert.equal(signedDoubleArea(outlineAtCeiling(room)) / 2, areaAboveFloor + partitionArea);
});

test("the wall a partition is attached to continues above it", () => {
  const room = roomWithPartition();
  const [lowWall] = room.low_walls;
  assert(lowWall);
  const wall = wallBehindLowWall(room, lowWall);
  assert.deepEqual([wall?.letter, wall?.start, wall?.end], ["D", [30, 210], [30, 200]]);
  assert.deepEqual(wall?.inward.map(Math.round), [1, 0]);
});
