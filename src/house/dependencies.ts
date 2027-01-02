/** What belongs to a selected thing: where its power comes from, what it feeds, what switches it. */
import type { House } from "./house.ts";
import { controlledBy, fedBy, indexDevices, parseReference, traceToSupply } from "./power.ts";
import type { Cable, Device } from "./schema.ts";

/** "source" lies towards the supply, "fed" goes dead with it, "control" switches or is switched. */
export type Relation = "source" | "fed" | "control";

/** Two things that depend on each other, by the ids of what is visible in a room. */
export interface DependencyLink {
  from: string;
  to: string;
  relation: Relation;
}

export interface Dependencies {
  /** Everything to highlight. For devices inside a panel, the panel is listed as well. */
  relations: ReadonlyMap<string, Relation | "selected">;
  links: DependencyLink[];
}

export const NO_DEPENDENCIES: Dependencies = { relations: new Map(), links: [] };

/** @param id a device, panel or cable */
export function dependenciesOf(house: House, id: string): Dependencies {
  const cable = house.cables.find((candidate) => candidate.id === id);
  return cable ? endsOf(house, cable) : dependenciesOfDevices(house, id);
}

function endsOf(house: House, cable: Cable): Dependencies {
  const relations = new Map<string, Relation | "selected">([[cable.id, "selected"]]);
  relations.set(placeOf(house, cable.from), "source");
  relations.set(placeOf(house, cable.to), "fed");
  return { relations, links: [] };
}

/** One step of power or control, from the side that gives to the side that receives. */
interface Step {
  from: string;
  to: string;
  relation: Relation;
  /** The end of the step that is not on the side of the selection. */
  member: Device;
}

function dependenciesOfDevices(house: House, id: string): Dependencies {
  // A panel stands for everything that is mounted in it.
  const starts = house.devices.filter((device) => device.id === id || panelOf(device) === id);
  const startIds = new Set(starts.map((device) => device.id));
  const steps = starts
    .flatMap((start) => [
      ...stepsToSupply(house, start),
      ...stepsToFed(house, start),
      ...stepsOfControl(house, start),
    ])
    .filter(({ member }) => !startIds.has(member.id));

  const relations = new Map<string, Relation | "selected">();
  const links = new Map<string, DependencyLink>();
  const mark = (markedId: string, relation: Relation): void => {
    if (!relations.has(markedId)) relations.set(markedId, relation);
  };
  for (const { member, relation, ...step } of steps) {
    mark(member.id, relation);
    mark(placeOf(house, member.id), relation);
    const [from, to] = [placeOf(house, step.from), placeOf(house, step.to)];
    const isShown = isPlaced(house, from) && isPlaced(house, to);
    if (from !== to && isShown) links.set(`${from} ${to}`, { from, to, relation });
  }
  relations.set(id, "selected");
  relations.set(placeOf(house, id), "selected");
  for (const cable of house.cables) {
    const link = links.get(`${placeOf(house, cable.from)} ${placeOf(house, cable.to)}`);
    if (link) relations.set(cable.id, link.relation);
  }
  return { relations, links: [...links.values()] };
}

function stepsToSupply(house: House, start: Device): Step[] {
  const chain = traceToSupply(indexDevices(house.devices), start).steps.map(({ device }) => device);
  return chain.slice(1).map((member, index) => ({
    from: member.id,
    to: chain[index]?.id ?? start.id,
    relation: "source",
    member,
  }));
}

function stepsToFed(house: House, start: Device): Step[] {
  return fedBy(house.devices, start.id).map((member) => ({
    from: member.power_from ?? start.id,
    to: member.id,
    relation: "fed",
    member,
  }));
}

function stepsOfControl(house: House, start: Device): Step[] {
  const controllerIds = start.controlled_by.map((reference) => parseReference(reference).id);
  const controllers = house.devices.filter(({ id }) => controllerIds.includes(id));
  return [
    ...controlledBy(house.devices, start.id).map(
      (member): Step => ({ from: start.id, to: member.id, relation: "control", member }),
    ),
    ...controllers.map(
      (member): Step => ({ from: member.id, to: start.id, relation: "control", member }),
    ),
  ];
}

/** Id of what is visible in a room: the thing itself, or the panel it is mounted in. */
export function placeOf(house: House, reference: string): string {
  const { id } = parseReference(reference);
  const device = house.devices.find((candidate) => candidate.id === id);
  return (device && panelOf(device)) ?? id;
}

/** Whether there is something to see of it. */
function isPlaced(house: House, id: string): boolean {
  const isPanel = house.panels.some((panel) => panel.id === id);
  return isPanel || house.devices.some((device) => device.id === id && device.location);
}

function panelOf({ location }: Device): string | undefined {
  return location && "panel" in location ? location.panel : undefined;
}
