import assert from "node:assert/strict";
import { test } from "node:test";
import { createPiece } from "../../house/design.ts";
import { ownPartsOf } from "./furniture.ts";

test("open stairs reach as high as closed ones but leave the space below free", () => {
  const closed = ownPartsOf(createPiece("stairs", [0, 0]));
  const open = ownPartsOf(createPiece("open_stairs", [0, 0]));

  const top = ({ position, size }: (typeof open)[number]) => Math.round(position[2] + size[2]);
  assert.deepEqual(open.map(top), closed.map(top));
  assert(closed.every(({ position }) => position[2] === 0));
  assert(open.every(({ size }) => size[2] === 5));
});
