/** How things are called in the page. */
import { findRoom, type House, roomIdOfDevice } from "../house/house.ts";
import type { Device } from "../house/schema.ts";
import { DEVICE_TYPE_NAMES } from "../texts/de.ts";

export function deviceName(device: Device): string {
  return device.name ?? DEVICE_TYPE_NAMES[device.type];
}

export function roomNameOfDevice(house: House, device: Device): string | undefined {
  const roomId = roomIdOfDevice(house, device);
  return roomId === undefined ? undefined : findRoom(house, roomId)?.room.name;
}
