import assert from "node:assert/strict";
import { test } from "node:test";
import { createPiece } from "../../house/design.ts";
import type { DesignFile } from "../../house/schema.ts";
import { emptyDesignFile } from "../../house/variants.ts";
import { DesignStore } from "./designStore.ts";

const plant = createPiece("plant", [100, 100]);
const hallWithPlant: DesignFile = { ...emptyDesignFile("hall"), furniture: [plant] };
const hallMoved: DesignFile = {
  ...hallWithPlant,
  furniture: [{ ...plant, position: [150, 100] }],
};

test("changes with the same key are undone together", () => {
  const store = new DesignStore([], {}, async () => "r1");
  store.change(hallWithPlant, "add");
  store.change({ ...hallWithPlant, furniture: [{ ...plant, rotation: 5 }] }, "drag");
  store.change(hallMoved, "drag");
  store.undo();
  assert.deepEqual(store.get("hall").furniture, hallWithPlant.furniture);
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
  store.change({ ...emptyDesignFile("attic"), furniture: [plant] }, "add");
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

function storeWithPlant() {
  const files: DesignFile[] = [];
  const store = new DesignStore([hallWithPlant], { hall: "r1" }, async (file) => {
    files.push(file);
    return `r${files.length + 1}`;
  });
  return { store, files };
}

function shownName(store: DesignStore): string | undefined {
  return store.variants("hall").find(({ isShown }) => isShown)?.name;
}

test("unsaved changes move into the new variant, and the original stays as saved", () => {
  const { store } = storeWithPlant();
  store.change(hallMoved, "drag");
  store.addVariant("hall");
  assert.equal(shownName(store), "Variante 2");
  assert.deepEqual(store.get("hall").furniture, hallMoved.furniture);
  store.showVariant("hall", "Standard");
  assert.deepEqual(store.get("hall").furniture, hallWithPlant.furniture);
});

test("switching between variants is not a change", () => {
  const { store } = storeWithPlant();
  store.addVariant("hall");
  store.undo();
  assert.equal(store.hasUnsavedChanges, false);
  store.showVariant("hall", "Standard");
  assert.equal(store.canUndo, false);
});

test("an activated variant is saved as the default, and undo shows the idea again", async () => {
  const { store, files } = storeWithPlant();
  store.addVariant("hall");
  store.change(hallMoved, "drag");
  store.renameShown("hall", "Fensterplatz");
  store.activateShown("hall");
  await store.save();
  assert.equal(files[0]?.name, "Fensterplatz");
  assert.deepEqual(files[0]?.furniture, hallMoved.furniture);
  assert.deepEqual(
    files[0]?.variants.map(({ name }) => name),
    ["Standard"],
  );
  store.undo();
  assert.equal(store.variants("hall").find(({ isActive }) => isActive)?.name, "Standard");
  assert.equal(shownName(store), "Fensterplatz");
});

test("throwing an idea away leads back to the active variant, which itself cannot be removed", () => {
  const { store } = storeWithPlant();
  store.addVariant("hall");
  store.removeShown("hall");
  store.removeShown("hall");
  assert.deepEqual(store.variants("hall"), [{ name: "Standard", isActive: true, isShown: true }]);
});

test("reverting brings back only the shown variant", async () => {
  const { store } = storeWithPlant();
  store.addVariant("hall");
  await store.save();
  store.change(hallMoved, "drag");
  assert.equal(store.isShownChanged("hall"), true);
  store.revertShown("hall");
  assert.equal(store.isShownChanged("hall"), false);
  assert.equal(store.hasUnsavedChanges, false);
});

test("a name that is empty or taken is ignored", () => {
  const { store } = storeWithPlant();
  store.addVariant("hall");
  store.renameShown("hall", "  ");
  store.renameShown("hall", "Standard");
  assert.equal(shownName(store), "Variante 2");
});
