/** Smallest useful house for tests: two rooms side by side, one circuit with an actuator. */
import type { House } from "./house.ts";
import type { Cable, Device, Floor, LowWall, Room } from "./schema.ts";

export function testFloor(changes: Partial<Floor> = {}): Floor {
  return {
    id: "ground",
    name: "Ground floor",
    elevation: 0,
    height: 250,
    outline: [
      [0, 0],
      [800, 0],
      [800, 400],
      [0, 400],
    ],
    rooms: [
      {
        id: "left",
        name: "Left",
        low_walls: [],
        corners: [
          [30, 30],
          [390, 30],
          [390, 370],
          [30, 370],
        ],
      },
      {
        id: "right",
        name: "Right",
        low_walls: [],
        corners: [
          [410, 30],
          [770, 30],
          [770, 370],
          [410, 370],
        ],
      },
    ],
    openings: [],
    ...changes,
  };
}

/** Room with a partition 10 x 100 that starts at the left wall. Its sides are E, F and G. */
export function roomWithPartition(
  lowWalls: LowWall[] = [{ walls: ["E", "F", "G"], height: 200 }],
): Room {
  return {
    id: "left",
    name: "Left",
    low_walls: lowWalls,
    corners: [
      [30, 30],
      [390, 30],
      [390, 370],
      [30, 370],
      [30, 210],
      [130, 210],
      [130, 200],
      [30, 200],
    ],
  };
}

export function testDevice(changes: Partial<Device> & Pick<Device, "id" | "type">): Device {
  return {
    controlled_by: [],
    photos: [],
    location: { room: "left", wall: "A", offset: 50, height: 30 },
    ...changes,
  };
}

export function testCable(from: string, to: string): Cable {
  return { id: `cable-${to}`, from, to, photos: [] };
}

/** Supply > breaker > actuator with two channels > lamp, without any issue. */
export function testHouse(changes: Partial<House> = {}): House {
  const location = { panel: "panel", modules: 1 };
  return {
    name: "Test house",
    floors: [testFloor()],
    panels: [
      {
        id: "panel",
        name: "Panel",
        location: { room: "right", wall: "B", offset: 50, height: 150 },
        photos: [],
      },
    ],
    devices: [
      testDevice({ id: "supply", type: "supply", location }),
      testDevice({ id: "breaker", type: "breaker", power_from: "supply", location }),
      testDevice({
        id: "actuator",
        type: "actuator",
        channels: 2,
        power_from: "breaker",
        location,
      }),
      testDevice({ id: "button", type: "switch" }),
      testDevice({
        id: "lamp",
        type: "light",
        power_from: "actuator/2",
        controlled_by: ["button"],
        location: { room: "left", ceiling: [100, 100] },
      }),
    ],
    cables: [testCable("actuator/2", "lamp")],
    designs: [],
    ...changes,
  };
}
