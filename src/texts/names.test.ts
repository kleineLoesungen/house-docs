import assert from "node:assert/strict";
import { test } from "node:test";
import { testDevice, testHouse } from "../house/testHouse.ts";
import { deviceTitle, titleOf } from "./names.ts";

const house = testHouse();

test("the room is part of the title", () => {
  const socket = testDevice({ id: "s", type: "socket", name: "Socket 1" });
  assert.equal(deviceTitle(house, socket), "Socket 1, Left");
});

test("a room that the name already contains is not repeated", () => {
  const light = testDevice({ id: "l", type: "light", name: "Light left" });
  assert.equal(deviceTitle(house, light), "Light left");
});

test("a device inside a panel is titled with the panel", () => {
  const breaker = house.devices.find(({ id }) => id === "breaker");
  assert(breaker);
  assert.equal(deviceTitle(house, { ...breaker, name: "B1" }), "B1, Panel");
});

test("a cable is titled with both ends", () => {
  const devices = house.devices.map((device) => ({ ...device, name: device.id }));
  assert.equal(titleOf({ ...house, devices }, "cable-lamp"), "actuator, Panel → lamp, Left");
  assert.equal(titleOf(house, "nothing"), undefined);
});
