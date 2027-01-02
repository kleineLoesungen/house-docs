/** Follows the power chain. `power_from` always points one step towards the house supply. */
import type { Device, DeviceType } from "./schema.ts";

export const OVERCURRENT_PROTECTION: ReadonlySet<DeviceType> = new Set(["breaker", "rcbo", "fuse"]);

/** May run on battery, radio or bus power or be out of use, and therefore need no `power_from`. */
export const POWER_OPTIONAL: ReadonlySet<DeviceType> = new Set([
  "supply",
  "data_socket",
  "switch",
  "sensor",
  "terminal",
  "other",
]);

export interface PowerStep {
  device: Device;
  /** Actuator channel through which the previous step is fed. */
  channel?: number;
}

export type ChainEnd = "supply" | "open" | "loop" | "unknown_reference";

export interface PowerChain {
  /** From the device itself up to the supply. */
  steps: PowerStep[];
  end: ChainEnd;
}

/** Splits "ACT-07/2" into id "ACT-07" and channel 2. */
export function parseReference(reference: string): { id: string; channel?: number } {
  const [id = "", channel] = reference.split("/");
  return channel === undefined ? { id } : { id, channel: Number(channel) };
}

export function indexDevices(devices: Device[]): Map<string, Device> {
  return new Map(devices.map((device) => [device.id, device]));
}

/** Walks from a device to the supply and reports how the walk ended. */
export function traceToSupply(devices: Map<string, Device>, start: Device): PowerChain {
  const steps: PowerStep[] = [{ device: start }];
  const visited = new Set([start.id]);
  let current = start;
  while (current.power_from) {
    const { id, channel } = parseReference(current.power_from);
    const next = devices.get(id);
    if (!next) return { steps, end: "unknown_reference" };
    if (visited.has(id)) return { steps, end: "loop" };
    visited.add(id);
    steps.push({ device: next, channel });
    current = next;
  }
  return { steps, end: current.type === "supply" ? "supply" : "open" };
}

/** The circuit breaker or fuse that protects a device: the nearest one towards the supply. */
export function findCircuit(devices: Map<string, Device>, device: Device): Device | undefined {
  const upstream = traceToSupply(devices, device).steps.slice(1);
  return upstream.find((step) => OVERCURRENT_PROTECTION.has(step.device.type))?.device;
}

/** Whether any step towards the supply is only assumed. */
export function isPowerAssumed(devices: Map<string, Device>, device: Device): boolean {
  return traceToSupply(devices, device).steps.some(
    (step) => step.device.power_certainty === "assumed",
  );
}

/** The panel a device is connected to: the nearest one towards the supply. */
export function findFeedingPanel(devices: Map<string, Device>, device: Device): string | undefined {
  const upstream = traceToSupply(devices, device).steps.slice(1);
  for (const { device: source } of upstream) {
    if (source.location && "panel" in source.location) return source.location.panel;
  }
  return undefined;
}

/** Devices fed directly by the given device. */
export function fedDirectlyBy(devices: Iterable<Device>, id: string): Device[] {
  return [...devices].filter(
    ({ power_from }) => power_from !== undefined && parseReference(power_from).id === id,
  );
}

/** Everything that loses power when the given device is switched off. */
export function fedBy(devices: Device[], id: string): Device[] {
  const found = new Map<string, Device>();
  const queue = [id];
  for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
    for (const device of fedDirectlyBy(devices, next)) {
      if (found.has(device.id) || device.id === id) continue;
      found.set(device.id, device);
      queue.push(device.id);
    }
  }
  return [...found.values()];
}

/** Devices that the given switch or sensor controls. */
export function controlledBy(devices: Device[], id: string): Device[] {
  return devices.filter((device) =>
    device.controlled_by.some((reference) => parseReference(reference).id === id),
  );
}
