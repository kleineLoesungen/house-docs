import assert from "node:assert/strict";
import { test } from "node:test";
import { testDevice, testHouse } from "../house/testHouse.ts";
import { buildSearchIndex, search } from "./searchIndex.ts";

const index = buildSearchIndex(
  testHouse({
    panels: [
      { id: "P1", name: "Cabinet", photos: [], location: { room: "right", wall: "A", offset: 9 } },
    ],
    devices: [
      testDevice({ id: "XS1", type: "socket", name: "Extra" }),
      testDevice({ id: "S12", type: "socket", name: "Desk" }),
      testDevice({ id: "S1", type: "socket", name: "Door" }),
    ],
  }),
);

function idsFor(query: string): string[] {
  return search(index, query).map(({ id }) => id);
}

test("the exact id comes first, then ids that start with the query", () => {
  assert.deepEqual(idsFor("s1"), ["S1", "S12", "XS1"]);
});

test("panels are found by their name", () => {
  assert.deepEqual(idsFor("cabinet"), ["P1"]);
});

test("a room is found before the things inside it", () => {
  assert.equal(idsFor("left")[0], "left");
  assert.equal(search(index, "left")[0]?.kind, "room");
});

test("a room comes before a breaker that is named after it", () => {
  const breaker = testDevice({ id: "A1", type: "breaker", name: "Left" });
  const [first] = search(buildSearchIndex(testHouse({ devices: [breaker] })), "left");
  assert.equal(first?.kind, "room");
});

test("all words have to match, in any order and case", () => {
  assert.deepEqual(idsFor("LEFT desk"), ["S12"]);
  assert.deepEqual(idsFor("right desk"), []);
});

test("without input nothing is found", () => {
  assert.deepEqual(idsFor("  "), []);
});
