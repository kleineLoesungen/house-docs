import assert from "node:assert/strict";
import { test } from "node:test";
import { findItemOrItsPanel, findRoomItem, listItemsInRoom, spotOf } from "./roomItems.ts";
import { testDevice, testFloor, testHouse } from "./testHouse.ts";

const floor = testFloor();

test("a room lists its panel first, then its devices by number", () => {
  const house = testHouse({
    panels: [
      { id: "P1", name: "Panel", photos: [], location: { room: "left", wall: "A", offset: 10 } },
    ],
    devices: [
      testDevice({ id: "L1", type: "light", location: { room: "left", ceiling: [100, 100] } }),
      testDevice({ id: "S10", type: "socket" }),
      testDevice({ id: "S9", type: "socket" }),
      testDevice({ id: "F1", type: "breaker", location: { panel: "P1", modules: 1 } }),
      testDevice({ id: "S1", type: "socket", location: { room: "right", wall: "A", offset: 50 } }),
    ],
  });

  const ids = listItemsInRoom(house, "left").map(({ id }) => id);

  assert.deepEqual(ids, ["P1", "S9", "S10", "L1"]);
});

test("a device inside a panel has no place of its own in the room", () => {
  const breaker = testDevice({ id: "F1", type: "breaker", location: { panel: "P1", modules: 1 } });
  assert.equal(findRoomItem(testHouse({ devices: [breaker] }), "F1"), undefined);
});

test("something inside a panel is found in the room at its panel", () => {
  const house = testHouse();
  assert.equal(findItemOrItsPanel(house, "breaker")?.id, "panel");
  assert.equal(findItemOrItsPanel(house, "button")?.id, "button");
});

test("the spot of a socket is on its wall, at its height and facing the room", () => {
  const [room] = floor.rooms;
  const item = findRoomItem(
    testHouse({ devices: [testDevice({ id: "S1", type: "socket" })] }),
    "S1",
  );
  assert(room && item);

  const spot = spotOf(floor, room, item);

  assert.deepEqual(spot?.position, [80, 30]);
  assert.equal(spot?.height, 30);
  // The upper wall of the plan looks down.
  assert.equal(spot?.inward?.[1], 1);
});
