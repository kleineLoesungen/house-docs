import assert from "node:assert/strict";
import { test } from "node:test";
import type { Cable } from "./schema.ts";
import { testCable, testDevice, testFloor, testHouse } from "./testHouse.ts";
import { describeRoom } from "./wallSheet.ts";

type Points = NonNullable<Cable["route"]>["points"];

/** Runs of one cable in the room "left", whose wall B is the line x = 390 and 20 cm thick. */
function runsOf(points: Points, changes: { floor?: string; elevation?: number } = {}) {
  const upper = testFloor({ id: "upper", elevation: 270, rooms: [] });
  const floor = testFloor({ elevation: changes.elevation ?? 0 });
  const route = { floor: changes.floor ?? "ground", certainty: "known" as const, points };
  const cables = [{ ...testCable("panel", "lamp"), route }];
  const house = testHouse({ cables, floors: [floor, upper] });
  const [room] = floor.rooms;
  assert(room);
  return describeRoom(house, floor, room).walls.flatMap(({ letter, runs }) =>
    runs.map(({ from, to }) => [letter, from, to]),
  );
}

test("a cable is placed on the wall as seen from inside the room", () => {
  assert.deepEqual(
    runsOf([
      [392, 130, 200],
      [392, 130, 30],
    ]),
    [["B", [100, 200], [100, 30]]],
  );
});

test("only the part that lies in the wall is kept", () => {
  assert.deepEqual(
    runsOf([
      [392, 130, 300],
      [392, 130, 100],
    ]),
    [["B", [100, 250], [100, 100]]],
  );
});

test("a cable that crosses the wall leaves a point", () => {
  const [run] = runsOf([
    [300, 130, 200],
    [500, 130, 200],
  ]);
  assert.deepEqual(run, ["B", [100, 200], [100, 200]]);
});

test("a cable on the far side of a thick wall belongs to the other room", () => {
  assert.deepEqual(
    runsOf([
      [408, 130, 200],
      [408, 130, 30],
    ]),
    [],
  );
});

test("a riser entered on another storey is moved to this one", () => {
  assert.deepEqual(
    runsOf(
      [
        [392, 130, 20],
        [392, 130, -100],
      ],
      { floor: "upper" },
    ),
    [["B", [100, 250], [100, 170]]],
  );
});

test("items keep their place, and a missing height is marked", () => {
  const unmeasured = { room: "left", wall: "A", offset: 80 };
  const house = testHouse({
    devices: [
      testDevice({ id: "a", type: "socket" }),
      testDevice({ id: "b", type: "socket", location: unmeasured }),
    ],
  });
  const [floor] = house.floors;
  const [room] = floor?.rooms ?? [];
  assert(floor && room);
  const { walls, cablesWithoutRoute } = describeRoom(house, floor, room);
  assert.deepEqual(
    walls[0]?.items.map(({ item, offset, isHeightKnown }) => [item.id, offset, isHeightKnown]),
    [
      ["a", 50, true],
      ["b", 80, false],
    ],
  );
  assert.deepEqual(cablesWithoutRoute, []);
});
