import assert from "node:assert/strict";
import { test } from "node:test";
import { supplyPathsOf } from "./supplyPath.ts";
import { testCable, testDevice, testHouse } from "./testHouse.ts";

const socket = testDevice({ id: "s1", type: "socket", power_from: "breaker" });
const looped = testDevice({ id: "s2", type: "socket", power_from: "s1" });
const data = testDevice({ id: "data", type: "data_socket" });
const base = testHouse();
const house = {
  ...base,
  devices: [...base.devices, socket, looped, data],
  cables: [...base.cables, testCable("panel", "s1"), testCable("panel", "data")],
};

function outline(ids: string[]) {
  return supplyPathsOf(house, ids).map(({ members, stops, end }) => ({
    members: members.map(({ device, via }) => (via ? `${device.id} via ${via.id}` : device.id)),
    stops: stops.map(({ place, steps, cable }) => [
      place,
      steps.map(({ device }) => device.id).join(" "),
      cable?.id,
    ]),
    end,
  }));
}

test("a lamp leads through everything in the panel to the supply", () => {
  assert.deepEqual(outline(["lamp"]), [
    {
      members: ["lamp"],
      stops: [["panel", "actuator breaker supply", "cable-lamp"]],
      end: "supply",
    },
  ]);
});

test("looped sockets share one path and say through which one they are fed", () => {
  assert.deepEqual(outline(["s1", "s2"]), [
    {
      members: ["s1", "s2 via s1"],
      stops: [["panel", "breaker supply", "cable-s1"]],
      end: "supply",
    },
  ]);
});

test("a network socket shows where its cable comes from", () => {
  assert.deepEqual(outline(["data"]), [
    { members: ["data"], stops: [["panel", "", "cable-data"]], end: "open" },
  ]);
});

test("something without power and without cable has no path", () => {
  assert.deepEqual(outline(["button"]), []);
});
