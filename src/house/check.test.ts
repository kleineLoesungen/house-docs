import assert from "node:assert/strict";
import { test } from "node:test";
import { checkHouse, type IssueCode } from "./check.ts";
import { createPiece } from "./design.ts";
import { withSide } from "./drywall.ts";
import type { House } from "./house.ts";
import type { Device, LowWall } from "./schema.ts";
import { roomWithPartition, testCable, testDevice, testFloor, testHouse } from "./testHouse.ts";
import { emptyDesignFile } from "./variants.ts";

const socketCable = testCable("breaker", "socket");

function codes(house: House, assets: string[] = []): IssueCode[] {
  return checkHouse(house, new Set(assets)).map((issue) => issue.code);
}

/** The valid test house plus one socket on the breaker. */
function withSocket(changes: Partial<Device>, cables = [socketCable]): House {
  const house = testHouse();
  const socket = testDevice({ id: "socket", type: "socket", power_from: "breaker", ...changes });
  return { ...house, devices: [...house.devices, socket], cables: [...house.cables, ...cables] };
}

test("a complete house has no issues", () => {
  assert.deepEqual(codes(withSocket({})), []);
});

test("ids must be unique across all kinds of things", () => {
  assert.deepEqual(codes(withSocket({ id: "left" }, [testCable("breaker", "left")])), [
    "duplicate_id",
  ]);
});

test("a reference to a missing device is an error", () => {
  assert(codes(withSocket({ controlled_by: ["nobody"] })).includes("unknown_reference"));
});

test("actuator channels must exist and must be given", () => {
  const onChannel = (reference: string) =>
    withSocket({ power_from: reference }, [testCable(reference, "socket")]);
  assert.deepEqual(codes(onChannel("actuator/1")), []);
  assert(codes(onChannel("actuator/3")).includes("unknown_channel"));
  assert(codes(onChannel("actuator")).includes("missing_channel"));
});

test("a consumer without a breaker in its chain is an error", () => {
  const house = withSocket({ power_from: "supply" }, [testCable("supply", "socket")]);
  assert.deepEqual(codes(house), ["no_overcurrent_protection"]);
});

test("a consumer without power source is a gap, a radio switch is not", () => {
  assert.deepEqual(codes(withSocket({ power_from: undefined }, [])), ["chain_open"]);
  assert.deepEqual(codes(withSocket({ type: "switch", power_from: undefined }, [])), []);
});

test("positions outside the wall or room are errors", () => {
  const onWall = { room: "left", wall: "A", offset: 999, height: 30 };
  assert.deepEqual(codes(withSocket({ location: onWall })), ["outside_wall"]);
  const onCeiling = { room: "left", ceiling: [-10, 50] as [number, number] };
  assert.deepEqual(codes(withSocket({ location: onCeiling })), ["outside_room"]);
  const missingWall = { ...onWall, wall: "F" };
  assert.deepEqual(codes(withSocket({ location: missingWall })), ["unknown_wall"]);
});

test("a cable must follow the power chain, unless it carries a signal", () => {
  assert.deepEqual(codes(withSocket({}, [testCable("actuator/1", "socket")])), [
    "cable_contradicts_chain",
  ]);
  assert.deepEqual(codes(withSocket({}, [socketCable, testCable("button", "actuator")])), []);
});

test("a consumer without documented cable is a gap", () => {
  assert.deepEqual(codes(withSocket({}, [])), ["no_cable"]);
});

test("missing images are reported", () => {
  const house = withSocket({ photos: ["photos/wall.jpg"] });
  assert.deepEqual(codes(house), ["missing_asset"]);
  assert.deepEqual(codes(house, ["photos/wall.jpg"]), []);
});

test("a drywall reports missing wallpaper and sockets beyond its edge", () => {
  const drywall = withSide(createPiece("drywall", [100, 100]), "back", {
    finish: { type: "image", file: "textures/leaves.png", width: 60, height: 60 },
    sockets: [{ offset: 400, height: 30 }],
  });
  const designs = [{ ...emptyDesignFile("left"), furniture: [drywall] }];
  assert.deepEqual(codes(testHouse({ designs })), ["outside_wall", "missing_asset"]);
});

test("openings must fit into their wall", () => {
  const opening = {
    id: "door",
    type: "door" as const,
    room: "left",
    wall: "B",
    offset: 300,
    width: 90,
    height: 200,
    sill: 0,
  };
  assert.deepEqual(codes(testHouse({ floors: [testFloor({ openings: [opening] })] })), [
    "outside_wall",
  ]);
});

/** The test house with a partition in the left room and one socket. */
function withPartition(lowWalls: LowWall[], socket: Partial<Device> = {}): House {
  const [, rightRoom] = testFloor().rooms;
  assert(rightRoom);
  const floors = [testFloor({ rooms: [roomWithPartition(lowWalls), rightRoom] })];
  return { ...withSocket(socket), floors };
}

test("devices fit on a low wall only up to its height", () => {
  const lowWalls = [{ walls: ["E", "F", "G"], height: 200 }];
  const at = (height: number) => ({ location: { room: "left", wall: "E", offset: 50, height } });
  assert.deepEqual(codes(withPartition(lowWalls, at(190))), []);
  assert.deepEqual(codes(withPartition(lowWalls, at(210))), ["outside_wall"]);
});

test("the sides of a low wall must exist, be connected and stay below the ceiling", () => {
  const invalid: LowWall[][] = [
    [{ walls: ["E", "G"], height: 200 }],
    [{ walls: ["G", "F", "E"], height: 200 }],
    [{ walls: ["H", "I"], height: 200 }],
    [{ walls: ["E", "F", "G"], height: 250 }],
  ];
  for (const lowWalls of invalid) {
    assert.deepEqual(codes(withPartition(lowWalls)), ["invalid_low_wall"]);
  }
});

/** The valid house with a room panel: actuator > terminal > lamp. */
function withRoomPanel(cables = [testCable("room-panel", "lamp")]): House {
  const house = testHouse();
  const [panel] = house.panels;
  assert(panel);
  const terminal = testDevice({
    id: "terminal",
    type: "terminal",
    power_from: "actuator/2",
    location: { panel: "room-panel", modules: 1 },
  });
  const devices = house.devices.map((device) =>
    device.id === "lamp" ? { ...device, power_from: "terminal" } : device,
  );
  return {
    ...house,
    panels: [panel, { ...panel, id: "room-panel" }],
    devices: [...devices, terminal],
    cables: [testCable("panel", "room-panel"), ...cables],
  };
}

test("cables may run from panel to panel and from a panel to its devices", () => {
  assert.deepEqual(codes(withRoomPanel()), []);
});

test("a cable from a panel that does not feed the device is a contradiction", () => {
  assert.deepEqual(codes(withRoomPanel([testCable("panel", "lamp")])), ["cable_contradicts_chain"]);
});

test("the cores for a lamp may pass through a socket of the same room panel", () => {
  const house = withRoomPanel([testCable("room-panel", "socket"), testCable("socket", "lamp")]);
  const socket = testDevice({ id: "socket", type: "socket", power_from: "terminal" });
  assert.deepEqual(codes({ ...house, devices: [...house.devices, socket] }), []);
});

test("a terminal without power is allowed, a consumer behind it is a gap", () => {
  const house = withRoomPanel();
  const devices = house.devices.map((device) =>
    device.id === "terminal" ? { ...device, power_from: undefined } : device,
  );
  const issues = checkHouse({ ...house, devices, cables: [] }, new Set());
  const open = issues.filter((issue) => issue.code === "chain_open");
  assert.deepEqual(
    open.map((issue) => issue.subject),
    ["lamp"],
  );
});

test("a missing height is a gap", () => {
  const location = { room: "left", wall: "A", offset: 50 };
  assert.deepEqual(codes(withSocket({ location })), ["no_height"]);
});

test("sockets in one frame need no cable between them", () => {
  const besideFirst = (offset: number): House => {
    const house = withSocket({});
    const second = testDevice({
      id: "second",
      type: "socket",
      power_from: "socket",
      location: { room: "left", wall: "A", offset, height: 30 },
    });
    return { ...house, devices: [...house.devices, second] };
  };
  assert.deepEqual(codes(besideFirst(57)), []);
  assert.deepEqual(codes(besideFirst(90)), ["no_cable"]);
});
