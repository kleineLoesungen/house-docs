/** How things are called in the page. An id alone says little, so the place goes with it. */
import { findRoom, type House, roomIdOfDevice } from "../house/house.ts";
import { parseReference } from "../house/power.ts";
import type { Device } from "../house/schema.ts";
import { DEVICE_TYPE_NAMES } from "../texts/de.ts";

export function deviceName(device: Device): string {
  return device.name ?? DEVICE_TYPE_NAMES[device.type];
}

export function roomNameOfDevice(house: House, device: Device): string | undefined {
  const roomId = roomIdOfDevice(house, device);
  return roomId === undefined ? undefined : findRoom(house, roomId)?.room.name;
}

/** Name with the room, or with the panel for what is mounted inside one. */
export function deviceTitle(house: House, device: Device): string {
  const name = deviceName(device);
  const place = placeOfDevice(house, device);
  const isPlaceInName = place && name.toLowerCase().includes(place.toLowerCase());
  return place && !isPlaceInName ? `${name}, ${place}` : name;
}

function placeOfDevice(house: House, device: Device): string | undefined {
  const { location } = device;
  if (location && "panel" in location) {
    return house.panels.find(({ id }) => id === location.panel)?.name;
  }
  return roomNameOfDevice(house, device);
}

/** Title of a device, panel or cable, or undefined if the id belongs to none of them. */
export function titleOf(house: House, reference: string): string | undefined {
  const { id } = parseReference(reference);
  const device = house.devices.find((candidate) => candidate.id === id);
  if (device) return deviceTitle(house, device);
  const panel = house.panels.find((candidate) => candidate.id === id);
  if (panel) return panel.name;
  const cable = house.cables.find((candidate) => candidate.id === id);
  if (!cable) return undefined;
  const [from, to] = [cable.from, cable.to].map((end) => titleOf(house, end) ?? end);
  return `${from} → ${to}`;
}
