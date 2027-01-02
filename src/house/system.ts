/** Power, network or smart home: what a device or cable belongs to. */
import { parseReference } from "./power.ts";
import type { Cable, Device, DeviceType, System } from "./schema.ts";

const SYSTEM_OF_TYPE: Partial<Record<DeviceType, System>> = {
  data_socket: "network",
  sensor: "smart_home",
  controller: "smart_home",
  gateway: "smart_home",
};

export function systemOf({ system, type }: Pick<Device, "system" | "type">): System {
  return system ?? SYSTEM_OF_TYPE[type] ?? "power";
}

/**
 * Only a cable whose known ends all belong to the same other system counts as that. In doubt it is a
 * power cable, because the wire between a switch and a lamp may carry mains voltage.
 */
export function systemOfCable(devices: Map<string, Device>, cable: Cable): System {
  if (cable.system) return cable.system;
  const ends = [cable.from, cable.to]
    .map((reference) => devices.get(parseReference(reference).id))
    .filter((device) => device !== undefined);
  const [first = "power", ...others] = ends.map((device) =>
    device.power_from ? "power" : systemOf(device),
  );
  return others.every((other) => other === first) ? first : "power";
}
