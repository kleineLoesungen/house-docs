import assert from "node:assert/strict";
import { test } from "node:test";
import { isInside } from "./geometry.ts";
import type { ItemSpot } from "./roomItems.ts";
import type { Furniture, Opening, PlanPoint } from "./schema.ts";
import { roomWithPartition, testFloor } from "./testHouse.ts";
import {
  findObstacles,
  findStandpoint,
  findStandpointFacing,
  type Obstacle,
  spotAhead,
  stepTowards,
  walkTowards,
} from "./walking.ts";

const LEFT_ROOM: PlanPoint = [200, 200];
const RIGHT_ROOM: PlanPoint = [600, 200];

/** Opening from the left into the right room, at the height of the two points above. */
function opening(changes: Partial<Opening> = {}): Opening {
  const size = { offset: 130, width: 80, height: 200, sill: 0 };
  return { id: "opening", type: "door", room: "left", wall: "B", ...size, ...changes };
}

function walkIntoRightRoom(openings: Opening[]): PlanPoint {
  return walkTowards(findObstacles(testFloor({ openings })), LEFT_ROOM, RIGHT_ROOM);
}

test("a door leads into the next room", () => {
  assert.deepEqual(walkIntoRightRoom([opening()]).map(Math.round), RIGHT_ROOM);
});

test("walls and windows stop the visitor in front of them", () => {
  const wallX = 390;
  for (const openings of [[], [opening({ type: "window" })]]) {
    const [x] = walkIntoRightRoom(openings);
    assert(x > wallX - 40 && x < wallX - 15, `stopped at ${x}`);
  }
});

test("nobody can leave the house through an outer door", () => {
  const obstacles = findObstacles(testFloor({ openings: [opening({ wall: "A" })] }));
  const [, y] = walkTowards(obstacles, LEFT_ROOM, [200, -300]);
  assert(y > 30);
});

test("walking at an angle against a wall slides along it", () => {
  const [x, y] = walkTowards(findObstacles(testFloor()), LEFT_ROOM, [500, 300]);
  assert(x < 390);
  assert(y > 280);
});

test("the visitor enters inside the room and not on furniture", () => {
  const room = roomWithPartition();
  const wardrobe: Furniture = {
    type: "cabinet",
    position: [320, 300],
    size: [100, 100, 200],
    rotation: 0,
    lift: 0,
    locked: false,
  };
  const empty = findStandpoint(room, []);
  const furnished = findStandpoint(room, [wardrobe]);
  assert(isInside(empty.position, room.corners));
  assert(isInside(furnished.position, room.corners));
  const isBesideWardrobe = furnished.position[0] < 300 || furnished.position[1] < 280;
  assert(isBesideWardrobe);
});

test("whoever sees a spot in the next room gets there without catching on the door frame", () => {
  const obstacles = findObstacles(testFloor({ openings: [opening()] }));
  // Lines through the door opening (y 160 to 240) that pass close to its sides.
  for (const startY of [60, 100, 200, 300, 340]) {
    for (const doorY of [163, 170, 200, 230, 237]) {
      const from: PlanPoint = [300, startY];
      const targetY = startY + (doorY - startY) * 1.5;
      const target: PlanPoint = [450, targetY];
      const reached = walkInFrames(obstacles, from, target);
      const isNearTarget = Math.hypot(reached[0] - target[0], reached[1] - target[1]) < 25;
      assert(isNearTarget, `from ${from} to ${target}, reached ${reached}`);
    }
  }
});

/** Like in the browser: many short moves instead of one long one. */
function walkInFrames(obstacles: Obstacle[], from: PlanPoint, to: PlanPoint): PlanPoint {
  let position = from;
  for (let frame = 0; frame < 300; frame++) {
    position = walkTowards(obstacles, position, stepTowards(position, to, 3.7));
  }
  return position;
}

test("the spot ahead is in front of the visitor and never in another room", () => {
  const room = roomWithPartition();
  assert.deepEqual(spotAhead(room, { position: [50, 90], lookAt: [60, 90] }), [300, 90]);
  assert.deepEqual(spotAhead(room, { position: [250, 90], lookAt: [260, 90] }), [375, 90]);
});

test("to show a socket, the visitor stands in front of it and looks down at it", () => {
  const [room] = testFloor().rooms;
  assert(room);
  const spot = { position: [200, 30], height: 30, inward: [0, 1] } satisfies ItemSpot;

  const { position, lookAt, lookAtHeight } = findStandpointFacing(room, [], spot);

  assert(Math.abs(position[0] - 200) <= 10 && Math.abs(position[1] - 180) <= 10, `${position}`);
  assert.deepEqual(lookAt, [200, 30]);
  assert.equal(lookAtHeight, 30);
});

test("a partition does not hide what the visitor is led to", () => {
  const room = roomWithPartition();
  // On the left wall just above the partition, whose upper side is at y = 200.
  const spot = { position: [30, 190], height: 30, inward: [1, 0] } satisfies ItemSpot;

  const { position } = findStandpointFacing(room, [], spot);

  assert(position[1] < 200, `stands at ${position}`);
});
