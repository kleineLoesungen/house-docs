/** The installation as a tree: supply, residual current devices, breakers, and behind them the rooms. */
import { type House, roomIdOfDevice } from "./house.ts";
import {
  indexDevices,
  OVERCURRENT_PROTECTION,
  POWER_OPTIONAL,
  parseReference,
  traceToSupply,
} from "./power.ts";
import type { Device, DeviceType } from "./schema.ts";

/** What a room loses when the device above it is switched off. */
export interface RoomLoad {
  roomId?: string;
  devices: Device[];
}

export interface CircuitNode {
  source: Device;
  children: CircuitNode[];
  loads: RoomLoad[];
}

export interface CircuitTree {
  roots: CircuitNode[];
  /** Devices that should have power but do not lead to any node. */
  unpowered: RoomLoad[];
}

const SOURCES: ReadonlySet<DeviceType> = new Set(["supply", "rcd", ...OVERCURRENT_PROTECTION]);

export function buildCircuitTree(house: House): CircuitTree {
  const devices = indexDevices(house.devices);
  const feeding = new Set(
    house.devices.flatMap(({ power_from }) => (power_from ? [parseReference(power_from).id] : [])),
  );
  const bySource = Map.groupBy(house.devices, (device) => findSource(devices, device)?.id);
  const isConsumer = (device: Device): boolean => !isIntermediate(device, feeding);

  const createNode = (source: Device): CircuitNode => {
    const members = bySource.get(source.id) ?? [];
    return {
      source,
      children: members.filter(isSource).map(createNode),
      loads: groupByRoom(house, members.filter(isConsumer)),
    };
  };

  const unattached = bySource.get(undefined) ?? [];
  const needsPower = ({ type, power_from }: Device): boolean =>
    power_from !== undefined || !POWER_OPTIONAL.has(type);
  return {
    roots: unattached.filter(isSource).map(createNode),
    unpowered: groupByRoom(house, unattached.filter(isConsumer).filter(needsPower)),
  };
}

function isSource(device: Device): boolean {
  return SOURCES.has(device.type);
}

/** Nearest node of the tree towards the supply. A chain that runs in a circle has none. */
function findSource(devices: Map<string, Device>, device: Device): Device | undefined {
  const { steps, end } = traceToSupply(devices, device);
  if (end === "loop") return undefined;
  return steps.slice(1).find((step) => isSource(step.device))?.device;
}

/** Nodes, terminals and whatever inside a panel only passes power on, such as an actuator. */
function isIntermediate(device: Device, feeding: ReadonlySet<string>): boolean {
  if (isSource(device) || device.type === "terminal") return true;
  const isInPanel = device.location !== undefined && "panel" in device.location;
  return isInPanel && feeding.has(device.id);
}

function groupByRoom(house: House, devices: Device[]): RoomLoad[] {
  const byRoom = Map.groupBy(devices, (device) => roomIdOfDevice(house, device));
  return [...byRoom].map(([roomId, members]) => ({ roomId, devices: members }));
}
