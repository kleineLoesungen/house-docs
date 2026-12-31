import assert from "node:assert/strict";
import { test } from "node:test";
import { createPiece } from "./design.ts";
import { designFileSchema } from "./schema.ts";
import {
  activateVariant,
  addVariant,
  emptyDesignFile,
  listVariants,
  lookOf,
  withLook,
} from "./variants.ts";

const file = { ...emptyDesignFile("hall"), furniture: [createPiece("plant", [100, 100])] };
const idea = { room: "hall", walls: {}, furniture: [createPiece("sofa", [100, 100])] };
const withIdea = addVariant(file, "Mit Sofa", idea);

function typesIn(look: ReturnType<typeof lookOf>): string[] | undefined {
  return look?.furniture.map(({ type }) => type);
}

test("an added idea does not change what is shown by default", () => {
  assert.deepEqual(typesIn(lookOf(withIdea, undefined)), ["plant"]);
  assert.deepEqual(typesIn(lookOf(withIdea, "Mit Sofa")), ["sofa"]);
  assert.equal(lookOf(withIdea, "unknown"), undefined);
});

test("activating keeps the previous variant under its name", () => {
  const activated = activateVariant(withIdea, "Mit Sofa", "Standard");
  assert.deepEqual(typesIn(lookOf(activated, undefined)), ["sofa"]);
  assert.deepEqual(typesIn(lookOf(activated, "Standard")), ["plant"]);
  assert.deepEqual(listVariants(activated, "Standard"), [
    { name: "Mit Sofa", isActive: true },
    { name: "Standard", isActive: false },
  ]);
});

test("updating an idea leaves the others alone", () => {
  const updated = withLook(withIdea, "Mit Sofa", { ...idea, furniture: [] });
  assert.deepEqual(typesIn(lookOf(updated, "Mit Sofa")), []);
  assert.deepEqual(typesIn(lookOf(updated, undefined)), ["plant"]);
});

test("the format refuses two variants with the same name", () => {
  const variants = [{ name: "A" }, { name: "A" }];
  assert.equal(designFileSchema.safeParse({ room: "hall", variants }).success, false);
  assert.equal(
    designFileSchema.safeParse({ room: "hall", name: "A", variants: [{ name: "A" }] }).success,
    false,
  );
  assert.equal(
    designFileSchema.safeParse({ room: "hall", variants: [{ name: "A" }] }).success,
    true,
  );
});
