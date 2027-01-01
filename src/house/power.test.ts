import assert from "node:assert/strict";
import { test } from "node:test";
import { fedBy, findCircuit, indexDevices, isPowerAssumed, traceToSupply } from "./power.ts";
import { testDevice, testHouse } from "./testHouse.ts";

const { devices } = testHouse();
const index = indexDevices(devices);
const lamp = index.get("lamp");
assert(lamp);

test("the chain leads from the lamp through its actuator channel to the supply", () => {
  const { steps, end } = traceToSupply(index, lamp);
  assert.deepEqual(
    steps.map((step) => [step.device.id, step.channel]),
    [
      ["lamp", undefined],
      ["actuator", 2],
      ["breaker", undefined],
      ["supply", undefined],
    ],
  );
  assert.equal(end, "supply");
});

test("a chain that runs in a circle ends instead of hanging", () => {
  const loop = [
    testDevice({ id: "a", type: "socket", power_from: "b" }),
    testDevice({ id: "b", type: "socket", power_from: "a" }),
  ];
  const [first] = loop;
  assert(first);
  assert.equal(traceToSupply(indexDevices(loop), first).end, "loop");
  assert.deepEqual(
    fedBy(loop, "a").map((device) => device.id),
    ["b"],
  );
});

test("switching off the breaker affects everything behind it", () => {
  assert.deepEqual(
    fedBy(devices, "breaker").map((device) => device.id),
    ["actuator", "lamp"],
  );
});

test("the circuit of a device is its nearest breaker", () => {
  assert.equal(findCircuit(index, lamp)?.id, "breaker");
});

test("an assumption about the actuator also applies to the lamp behind it", () => {
  assert.equal(isPowerAssumed(index, lamp), false);
  const withAssumption = devices.map((device) =>
    device.id === "actuator" ? { ...device, power_certainty: "assumed" as const } : device,
  );
  assert.equal(isPowerAssumed(indexDevices(withAssumption), lamp), true);
});
