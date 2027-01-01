import assert from "node:assert/strict";
import { test } from "node:test";
import { createPiece } from "./design.ts";
import { isOnDrywall, nextSocket, withSide } from "./drywall.ts";

const drywall = createPiece("drywall", [0, 0]);

test("the first planned socket is in the middle, the second next to it in the same frame", () => {
  const first = nextSocket(drywall, "front");
  assert.deepEqual(first, { offset: 75, height: 30 });

  const withOne = withSide(drywall, "front", { sockets: [first] });
  assert.deepEqual(nextSocket(withOne, "front"), { offset: 82.1, height: 30 });
});

test("both sides are planned separately", () => {
  const piece = withSide(drywall, "back", { sockets: [{ offset: 20, height: 105 }] });
  assert.equal(nextSocket(piece, "front").offset, 75);
});

test("a side without finish and sockets disappears", () => {
  const painted = withSide(drywall, "front", {
    finish: { type: "paint", color: "#ffffff" },
    sockets: [],
  });
  assert.equal(withSide(painted, "front", { sockets: [] }).front, undefined);
});

test("a socket is no longer on a wall that became too short", () => {
  assert(isOnDrywall(drywall, { offset: 120, height: 30 }));
  assert(!isOnDrywall({ ...drywall, size: [100, 10, 250] }, { offset: 120, height: 30 }));
});
