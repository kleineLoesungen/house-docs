import assert from "node:assert/strict";
import { test } from "node:test";
import { dependenciesOf } from "./dependencies.ts";
import { testCable, testDevice, testHouse } from "./testHouse.ts";

const house = testHouse();

test("a lamp leads through its panel to the supply and to its switch", () => {
  const { relations, links } = dependenciesOf(house, "lamp");
  assert.equal(relations.get("lamp"), "selected");
  assert.equal(relations.get("breaker"), "source");
  assert.equal(relations.get("panel"), "source");
  assert.equal(relations.get("button"), "control");
  assert.deepEqual(links, [
    { from: "panel", to: "lamp", relation: "source" },
    { from: "button", to: "lamp", relation: "control" },
  ]);
});

test("a cable that starts at a panel belongs to the devices inside that panel", () => {
  const withPanelCable = { ...house, cables: [testCable("panel", "lamp")] };
  assert.equal(dependenciesOf(withPanelCable, "lamp").relations.get("cable-lamp"), "source");
  assert.equal(dependenciesOf(withPanelCable, "breaker").relations.get("cable-lamp"), "fed");
});

test("a cable to an independent device of the same panel does not belong to it", () => {
  const other = testDevice({ id: "other", type: "socket", power_from: "supply" });
  const both = {
    ...house,
    devices: [...house.devices, other],
    cables: [testCable("panel", "lamp"), testCable("panel", "other")],
  };
  const { relations } = dependenciesOf(both, "breaker");
  assert.equal(relations.get("cable-lamp"), "fed");
  assert.equal(relations.has("cable-other"), false);
  assert.equal(relations.has("other"), false);
});

test("the panel of a selected breaker is marked as selected", () => {
  const { relations } = dependenciesOf(house, "breaker");
  assert.equal(relations.get("panel"), "selected");
  assert.equal(relations.get("lamp"), "fed");
});

test("a panel stands for everything that is mounted in it", () => {
  const { relations, links } = dependenciesOf(house, "panel");
  assert.equal(relations.get("panel"), "selected");
  assert.equal(relations.get("lamp"), "fed");
  assert.deepEqual(links, [{ from: "panel", to: "lamp", relation: "fed" }]);
});

test("a cable leads to both of its ends", () => {
  const { relations } = dependenciesOf(house, "cable-lamp");
  assert.deepEqual(
    [...relations],
    [
      ["cable-lamp", "selected"],
      ["panel", "source"],
      ["lamp", "fed"],
    ],
  );
});

test("something without a place belongs to the selection but has no link", () => {
  const supply = { ...testDevice({ id: "supply", type: "supply" }), location: undefined };
  const devices = house.devices.map((device) => (device.id === "supply" ? supply : device));
  const { relations, links } = dependenciesOf({ ...house, devices }, "breaker");
  assert.equal(relations.get("supply"), "source");
  assert.deepEqual(links, [{ from: "panel", to: "lamp", relation: "fed" }]);
});
