import assert from "node:assert/strict";
import { test } from "node:test";
import { indexDevices } from "./power.ts";
import { systemOf, systemOfCable } from "./system.ts";
import { testCable, testDevice } from "./testHouse.ts";

const devices = [
  testDevice({ id: "data", type: "data_socket" }),
  testDevice({ id: "sensor", type: "sensor" }),
  testDevice({ id: "switch", type: "switch" }),
  testDevice({ id: "powered-sensor", type: "sensor", power_from: "socket" }),
  testDevice({ id: "socket", type: "socket" }),
];
const index = indexDevices(devices);

test("the system follows from the type and can be entered", () => {
  assert.equal(systemOf({ type: "data_socket" }), "network");
  assert.equal(systemOf({ type: "socket" }), "power");
  assert.equal(systemOf({ type: "other", system: "smart_home" }), "smart_home");
});

test("a cable belongs to the system of its ends", () => {
  assert.equal(systemOfCable(index, testCable("panel", "data")), "network");
  assert.equal(systemOfCable(index, testCable("sensor", "panel")), "smart_home");
  assert.equal(systemOfCable(index, testCable("panel", "socket")), "power");
  assert.equal(
    systemOfCable(index, { ...testCable("panel", "socket"), system: "network" }),
    "network",
  );
});

test("in doubt a cable carries mains voltage, such as from a switch or sensor to a lamp", () => {
  assert.equal(systemOfCable(index, testCable("sensor", "socket")), "power");
  assert.equal(systemOfCable(index, testCable("switch", "socket")), "power");
  assert.equal(systemOfCable(index, testCable("panel", "switch")), "power");
});

test("the cable that feeds a sensor is a power cable", () => {
  assert.equal(systemOfCable(index, testCable("panel", "powered-sensor")), "power");
});
