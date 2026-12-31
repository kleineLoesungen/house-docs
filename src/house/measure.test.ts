import assert from "node:assert/strict";
import { test } from "node:test";
import { createPiece } from "./design.ts";
import {
  type Measurement,
  measureOnSurface,
  measureOnWall,
  measurePiece,
  measureWall,
} from "./measure.ts";
import type { Opening } from "./schema.ts";
import { roomWithPartition, testFloor } from "./testHouse.ts";

/** Wall A is 360 cm long; the window lies 100 to 220 cm from its left corner. */
const window: Opening = {
  id: "window",
  type: "window",
  room: "left",
  wall: "A",
  offset: 100,
  width: 120,
  height: 130,
  sill: 90,
};
const floor = testFloor({ openings: [window] });
const [room = roomWithPartition()] = floor.rooms;

/** Example: { leftCorner: [50], toWall: [100, 260] } */
function numbersOf(measurement: Measurement | undefined): Record<string, number[]> {
  const numbers: Record<string, number[]> = {};
  for (const { name, centimetres } of measurement?.dimensions ?? []) {
    numbers[name] = [...(numbers[name] ?? []), centimetres];
  }
  return numbers;
}

test("a socket is measured to both corners, floor, ceiling and the next window", () => {
  const measurement = measureOnWall(
    floor,
    room,
    { room: "left", wall: "A", offset: 60, height: 30 },
    30,
  );
  assert.deepEqual(numbersOf(measurement), {
    leftCorner: [60],
    rightCorner: [300],
    toOpening: [40],
    floor: [30],
    ceiling: [220],
  });
});

test("below a window the space up to the window is measured as well", () => {
  const location = { room: "left", wall: "A", offset: 150, height: 30 };
  assert.deepEqual(numbersOf(measureOnWall(floor, room, location, 30)).toOpeningAbove, [60]);
});

test("without a known height nothing is claimed about floor and ceiling", () => {
  const measurement = measureOnWall(floor, room, { room: "left", wall: "A", offset: 60 }, 30);
  assert.equal(measurement?.isHeightUnknown, true);
  assert.deepEqual(Object.keys(numbersOf(measurement)), ["leftCorner", "rightCorner", "toOpening"]);
});

test("on a low wall the distance ends at its top, not at the ceiling", () => {
  const partition = roomWithPartition();
  const location = { room: "left", wall: "E", offset: 20, height: 120 };
  const numbers = numbersOf(
    measureOnWall(testFloor({ rooms: [partition] }), partition, location, 120),
  );
  assert.deepEqual(numbers.wallTop, [80]);
  assert.equal(numbers.ceiling, undefined);
});

test("a ceiling lamp is measured to the walls around it", () => {
  const measurement = measureOnSurface(floor, room, { room: "left", ceiling: [100, 120] });
  assert.deepEqual(numbersOf(measurement), { toWall: [100, 260, 120, 220] });
});

test("a wall shows its size, its openings and the pieces in between", () => {
  const measurement = measureWall(floor, room, "A");
  assert.deepEqual(numbersOf(measurement), {
    length: [360],
    height: [250],
    wallPiece: [100, 140],
    openingWidth: [120],
    openingHeight: [130],
    openingSill: [90],
  });
  assert.equal(measurement?.area, 7.44);
});

test("furniture is measured from its sides, and touching a wall is no distance", () => {
  const cabinet = createPiece("cabinet", [50, 30]);
  const measurement = measurePiece(room, { ...cabinet, size: [100, 60, 200] });
  assert.deepEqual(numbersOf(measurement), {
    width: [100],
    depth: [60],
    height: [200],
    toWall: [260, 280],
  });
});

test("a turned piece is measured along its own sides", () => {
  const cabinet = createPiece("cabinet", [180, 170]);
  const numbers = numbersOf(measurePiece(room, { ...cabinet, size: [100, 60, 200], rotation: 90 }));
  assert.deepEqual(numbers.toWall?.map(Math.round), [120, 120, 150, 150]);
});
