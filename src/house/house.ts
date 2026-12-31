/** The whole house as one object, independent of how it is split into files. */
import type {
  Cable,
  DesignFile,
  Device,
  ElectricalFile,
  Floor,
  HouseFile,
  Panel,
  Room,
} from "./schema.ts";

export interface House {
  name: string;
  note?: string;
  /** Sorted from bottom to top. */
  floors: Floor[];
  panels: Panel[];
  /** Includes the devices mounted inside panels. */
  devices: Device[];
  cables: Cable[];
  designs: DesignFile[];
}

export interface HouseParts {
  house: HouseFile;
  floors: Floor[];
  electrical: ElectricalFile[];
  designs: DesignFile[];
}

/** Merges the parsed files into one house. */
export function assembleHouse(parts: HouseParts): House {
  const panelsWithDevices = parts.electrical.flatMap((file) => file.panels);
  return {
    ...parts.house,
    floors: parts.floors.toSorted((a, b) => a.elevation - b.elevation),
    panels: panelsWithDevices.map(({ devices: _devices, ...panel }) => panel),
    devices: [
      ...panelsWithDevices.flatMap(devicesInPanel),
      ...parts.electrical.flatMap((file) => file.devices),
    ],
    cables: parts.electrical.flatMap((file) => file.cables),
    designs: parts.designs,
  };
}

function devicesInPanel(panel: ElectricalFile["panels"][number]): Device[] {
  return panel.devices.map(({ rail, slot, modules, ...device }) => ({
    ...device,
    location: { panel: panel.id, rail, slot, modules },
  }));
}

/** Finds a room and the floor it is on. */
export function findRoom(house: House, roomId: string): { room: Room; floor: Floor } | undefined {
  for (const floor of house.floors) {
    const room = floor.rooms.find((candidate) => candidate.id === roomId);
    if (room) return { room, floor };
  }
  return undefined;
}

/** Room in which a device is found; for devices inside a panel, the room of that panel. */
export function roomIdOfDevice(house: House, device: Device): string | undefined {
  const { location } = device;
  if (!location) return undefined;
  if ("room" in location) return location.room;
  return house.panels.find((panel) => panel.id === location.panel)?.location.room;
}
