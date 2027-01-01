import assert from "node:assert/strict";
import { test } from "node:test";
import { buildCircuitTree, type CircuitNode, type RoomLoad } from "./circuitTree.ts";
import type { Device } from "./schema.ts";
import { testDevice, testHouse } from "./testHouse.ts";

const inPanel = { panel: "panel", modules: 1 };

function treeWith(...devices: Device[]) {
  const house = testHouse();
  return buildCircuitTree({ ...house, devices: [...house.devices, ...devices] });
}

function outline({ source, children, loads }: CircuitNode): unknown {
  return { [source.id]: children.map(outline), loads: loads.map(loadOutline) };
}

function loadOutline({ roomId, devices }: RoomLoad): unknown {
  return [roomId, devices.map(({ id }) => id)];
}

test("a lamp behind an actuator belongs to the breaker, and the actuator is left out", () => {
  const { roots, unpowered } = treeWith();
  assert.deepEqual(roots.map(outline), [
    { supply: [{ breaker: [], loads: [["left", ["lamp"]]] }], loads: [] },
  ]);
  assert.deepEqual(unpowered, []);
});

test("a breaker lists its consumers by room, also those looped through a socket", () => {
  const right = { room: "right", wall: "A", offset: 50, height: 30 };
  const { roots } = treeWith(
    testDevice({ id: "s1", type: "socket", power_from: "breaker", location: right }),
    testDevice({ id: "s2", type: "socket", power_from: "s1", location: right }),
  );
  assert.deepEqual(roots[0]?.children[0]?.loads.map(loadOutline), [
    ["left", ["lamp"]],
    ["right", ["s1", "s2"]],
  ]);
});

test("a device inside the panel that feeds nothing is a consumer in the room of the panel", () => {
  const { roots } = treeWith(
    testDevice({ id: "controller", type: "controller", power_from: "breaker", location: inPanel }),
  );
  assert.deepEqual(roots[0]?.children[0]?.loads.map(loadOutline), [
    ["left", ["lamp"]],
    ["right", ["controller"]],
  ]);
});

test("a socket on a dead terminal is listed without power, a battery switch is not", () => {
  const { unpowered } = treeWith(
    testDevice({ id: "dead", type: "terminal", location: inPanel }),
    testDevice({ id: "socket", type: "socket", power_from: "dead" }),
  );
  assert.deepEqual(unpowered.map(loadOutline), [["left", ["socket"]]]);
});

test("breakers that feed each other are still shown", () => {
  const { roots } = treeWith(
    testDevice({ id: "a", type: "breaker", power_from: "b", location: inPanel }),
    testDevice({ id: "b", type: "breaker", power_from: "a", location: inPanel }),
  );
  assert.deepEqual(
    roots.map(({ source }) => source.id),
    ["supply", "a", "b"],
  );
});
