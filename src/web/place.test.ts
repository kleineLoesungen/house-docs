import assert from "node:assert/strict";
import { test } from "node:test";
import { formatPlace, parsePlace } from "./place.ts";

const views = ["rooms", "electrical"] as const;

test("a place is read back from the address it was written to", () => {
  const place = { view: "electrical", id: "LS 1/ä" } as const;
  assert.deepEqual(parsePlace(formatPlace(place), views), place);
  assert.deepEqual(parsePlace(formatPlace({ view: "rooms" }), views), { view: "rooms" });
});

test("an address that names no view is ignored", () => {
  assert.equal(parsePlace("", views), undefined);
  assert.equal(parsePlace("#nothing/x", views), undefined);
});

test("a damaged id leaves the view", () => {
  assert.deepEqual(parsePlace("#rooms/%E0%A4%A", views), { view: "rooms" });
});
