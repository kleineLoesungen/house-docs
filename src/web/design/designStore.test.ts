import assert from "node:assert/strict";
import { test } from "node:test";
import { createPiece, emptyDesign } from "../../house/design.ts";
import type { RoomDesign } from "../../house/schema.ts";
import { DesignStore } from "./designStore.ts";

const plant = createPiece("plant", [100, 100]);
const hallWithPlant: RoomDesign = { ...emptyDesign("hall"), furniture: [plant] };
const hallMoved: RoomDesign = {
  ...hallWithPlant,
  furniture: [{ ...plant, position: [150, 100] }],
};

test("changes with the same key are undone together", () => {
  const store = new DesignStore([], {}, async () => "r1");
  store.change(hallWithPlant, "add");
  store.change({ ...hallWithPlant, furniture: [{ ...plant, rotation: 5 }] }, "drag");
  store.change(hallMoved, "drag");
  store.undo();
  assert.deepEqual(store.get("hall"), hallWithPlant);
  store.undo();
  assert.equal(store.canUndo, false);
  assert.equal(store.hasUnsavedChanges, false);
});

test("saving sends the known revision and remembers the new one", async () => {
  const sent: string[] = [];
  const store = new DesignStore([hallWithPlant], { hall: "r1" }, async (design, revision) => {
    sent.push(`${design.room} ${revision}`);
    return "r2";
  });
  store.change(hallMoved, "drag");
  await store.save();
  assert.equal(store.hasUnsavedChanges, false);
  store.change(hallWithPlant, "drag back");
  store.change({ ...emptyDesign("attic"), furniture: [plant] }, "add");
  await store.save();
  assert.deepEqual(sent, ["hall r1", "hall r2", "attic new"]);
});

test("a change made while saving stays unsaved", async () => {
  let finishSaving = (_revision: string): void => undefined;
  const store = new DesignStore([], {}, () => new Promise((resolve) => (finishSaving = resolve)));
  store.change(hallWithPlant, "add");
  const saving = store.save();
  store.change(hallMoved, "drag");
  finishSaving("r1");
  await saving;
  assert.equal(store.hasUnsavedChanges, true);
});

test("after a failed save the changes are still there", async () => {
  const store = new DesignStore([], {}, () => Promise.reject(new Error("offline")));
  store.change(hallWithPlant, "add");
  await assert.rejects(store.save());
  assert.equal(store.hasUnsavedChanges, true);
});
