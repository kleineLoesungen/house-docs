/** How the devices of a room are connected to the supply, one path for all that share it. */
import { placeOf } from "./dependencies.ts";
import type { House } from "./house.ts";
import { type ChainEnd, indexDevices, type PowerStep, traceToSupply } from "./power.ts";
import type { Cable, Device } from "./schema.ts";

export interface SupplyPath {
  /** Devices in the room that share the path; `via` is the one they are looped through. */
  members: { device: Device; via?: Device }[];
  stops: SupplyStop[];
  end: ChainEnd;
}

/** One panel, or a device outside of any panel, with everything the path passes in it. */
export interface SupplyStop {
  /** Id of the panel or device. */
  place: string;
  steps: PowerStep[];
  /** Cable that leads from here towards the room, if it is documented. */
  cable?: Cable;
}

/** @param ids devices of one room, in the order in which they should appear */
export function supplyPathsOf(house: House, ids: string[]): SupplyPath[] {
  const devices = indexDevices(house.devices);
  const paths = new Map<string, SupplyPath>();
  for (const id of ids) {
    const device = devices.get(id);
    const path = device && pathOf(house, devices, device);
    if (!device || !path) continue;
    const key = path.stops.flatMap(({ steps, place }) => [place, ...steps.map(stepKey)]).join(" ");
    const shared = paths.get(key) ?? { ...path, members: [] };
    shared.members.push(...path.members);
    paths.set(key, shared);
  }
  return [...paths.values()];
}

function pathOf(
  house: House,
  devices: Map<string, Device>,
  device: Device,
): SupplyPath | undefined {
  if (!device.power_from) return pathOfSignal(house, device);
  const { steps, end } = traceToSupply(devices, device);
  const upstream = steps.slice(1);
  // Sockets that are looped through each other share everything after the last of them.
  const firstStop = upstream.findIndex(({ device: source }) => !isInRoom(source));
  const loops = firstStop === -1 ? upstream : upstream.slice(0, firstStop);
  const stops: SupplyStop[] = [];
  for (const step of firstStop === -1 ? [] : upstream.slice(firstStop)) {
    const place = placeOf(house, step.device.id);
    const last = stops.at(-1);
    if (last?.place === place) last.steps.push(step);
    else {
      const towards = last?.place ?? loops.at(-1)?.device.id ?? device.id;
      stops.push({ place, steps: [step], cable: findCable(house, place, towards) });
    }
  }
  return { members: [{ device, via: loops[0]?.device }], stops, end };
}

/** Network and smart home devices have no power chain, only the cable that arrives at them. */
function pathOfSignal(house: House, device: Device): SupplyPath | undefined {
  const cable = house.cables.find(({ to }) => placeOf(house, to) === device.id);
  if (!cable) return undefined;
  const stops = [{ place: placeOf(house, cable.from), steps: [], cable }];
  return { members: [{ device }], stops, end: "open" };
}

function findCable(house: House, from: string, to: string): Cable | undefined {
  return house.cables.find(
    (cable) => placeOf(house, cable.from) === from && placeOf(house, cable.to) === to,
  );
}

function isInRoom({ location }: Device): boolean {
  return location !== undefined && "room" in location;
}

function stepKey({ device, channel }: PowerStep): string {
  return `${device.id}/${channel ?? ""}`;
}
