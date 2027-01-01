/** Looks for contradictions and gaps in the documentation. Knows nothing about files or UI texts. */
import { finishesOf, isOnDrywall, SIDE_NAMES, type SideName, sideOf } from "./drywall.ts";
import {
  findWall,
  fromFirstCorner,
  isConnected,
  isInside,
  resolveOpening,
  signedDoubleArea,
  wallHeight,
} from "./geometry.ts";
import { findRoom, type House } from "./house.ts";
import {
  findCircuit,
  findFeedingPanel,
  indexDevices,
  parseReference,
  traceToSupply,
} from "./power.ts";
import type {
  Cable,
  Device,
  DeviceType,
  Finish,
  Floor,
  Furniture,
  Room,
  WallLocation,
} from "./schema.ts";

export type IssueCode =
  | "invalid_file"
  | "missing_file"
  | "duplicate_id"
  | "unknown_reference"
  | "unknown_room"
  | "unknown_wall"
  | "unknown_channel"
  | "missing_channel"
  | "missing_asset"
  | "corners_not_clockwise"
  | "invalid_low_wall"
  | "outside_wall"
  | "outside_room"
  | "opening_without_far_side"
  | "duplicate_design"
  | "chain_open"
  | "chain_loop"
  | "no_overcurrent_protection"
  | "no_location"
  | "no_height"
  | "cable_contradicts_chain"
  | "no_cable";

export interface Issue {
  /** Errors are contradictions, warnings are gaps that may be filled later. */
  severity: "error" | "warning";
  code: IssueCode;
  /** Id or file the issue is about. */
  subject: string;
  /** The offending value, if there is one. */
  detail?: string;
}

/** Upstream parts of the installation, which sit before any circuit breaker. */
const BEFORE_PROTECTION: ReadonlySet<DeviceType> = new Set([
  "supply",
  "meter",
  "main_switch",
  "surge_protection",
  "rcd",
  "breaker",
  "rcbo",
  "fuse",
]);
/** May run on battery, radio or bus power or be out of use, and therefore need no `power_from`. */
const POWER_OPTIONAL: ReadonlySet<DeviceType> = new Set([
  "supply",
  "switch",
  "sensor",
  "terminal",
  "other",
]);

/** Distance of two sockets in one frame: 7.1 cm, with some tolerance for measuring. */
const MAX_FRAME_PITCH_CM = 8;
/** Cables starting here carry signals, so they do not have to follow the power chain. */
const SIGNAL_SOURCES: ReadonlySet<DeviceType> = new Set([
  "switch",
  "sensor",
  "controller",
  "gateway",
]);

/**
 * Runs all rules.
 * @param assets paths of existing files below `assets/`
 */
export function checkHouse(house: House, assets: ReadonlySet<string>): Issue[] {
  return [
    ...checkDuplicateIds(house),
    ...house.floors.flatMap(checkFloor),
    ...checkLocations(house),
    ...checkPower(house),
    ...checkCables(house),
    ...checkDesigns(house),
    ...checkAssets(house, assets),
  ];
}

function error(code: IssueCode, subject: string, detail?: string): Issue {
  return { severity: "error", code, subject, detail };
}

function warning(code: IssueCode, subject: string, detail?: string): Issue {
  return { severity: "warning", code, subject, detail };
}

function checkDuplicateIds(house: House): Issue[] {
  const ids = [
    ...house.floors.flatMap((floor) => [floor.id, ...floor.rooms.map((room) => room.id)]),
    ...house.floors.flatMap((floor) => floor.openings.map((opening) => opening.id)),
    ...[...house.panels, ...house.devices, ...house.cables].map((item) => item.id),
  ];
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  return [...new Set(duplicates)].map((id) => error("duplicate_id", id));
}

function checkFloor(floor: Floor): Issue[] {
  const outlines = [{ id: floor.id, corners: floor.outline }, ...floor.rooms];
  const wrongOrder = outlines
    .filter(({ corners }) => signedDoubleArea(corners) <= 0)
    .map(({ id }) => error("corners_not_clockwise", id));

  const openings = floor.openings.flatMap((opening) => {
    const room = floor.rooms.find((candidate) => candidate.id === opening.room);
    if (!room) return [error("unknown_room", opening.id, opening.room)];
    const wall = findWall(room, opening.wall);
    if (!wall) return [error("unknown_wall", opening.id, opening.wall)];
    const isTooWide = opening.offset + opening.width > wall.length;
    const isTooHigh = opening.sill + opening.height > wallHeight(floor, room, opening.wall);
    if (isTooWide || isTooHigh) return [error("outside_wall", opening.id)];
    if (!resolveOpening(floor, opening)) return [error("opening_without_far_side", opening.id)];
    return [];
  });
  return [...wrongOrder, ...floor.rooms.flatMap((room) => checkLowWalls(floor, room)), ...openings];
}

function checkLowWalls(floor: Floor, room: Room): Issue[] {
  const allLetters = room.low_walls.flatMap(({ walls }) => walls);
  return room.low_walls
    .filter((lowWall) => {
      const isRepeated = lowWall.walls.some(
        (letter) => allLetters.indexOf(letter) !== allLetters.lastIndexOf(letter),
      );
      const isLow = lowWall.height < floor.height;
      return isRepeated || !isLow || !isConnected(room, lowWall);
    })
    .map(({ walls }) => error("invalid_low_wall", room.id, walls.join(", ")));
}

function checkLocations(house: House): Issue[] {
  const panels = house.panels.flatMap((panel) =>
    checkWallLocation(house, panel.id, panel.location),
  );
  return [...panels, ...house.devices.flatMap((device) => checkDeviceLocation(house, device))];
}

function checkDeviceLocation(house: House, { id, type, location }: Device): Issue[] {
  if (!location) return type === "supply" ? [] : [warning("no_location", id)];
  if ("panel" in location) return [];
  if ("wall" in location) return checkWallLocation(house, id, location);

  const found = findRoom(house, location.room);
  if (!found) return [error("unknown_room", id, location.room)];
  const position = "ceiling" in location ? location.ceiling : location.floor;
  const isInRoom = isInside(fromFirstCorner(found.room, position), found.room.corners);
  return isInRoom ? [] : [error("outside_room", id, location.room)];
}

function checkWallLocation(house: House, id: string, location: WallLocation): Issue[] {
  const found = findRoom(house, location.room);
  if (!found) return [error("unknown_room", id, location.room)];
  const wall = findWall(found.room, location.wall);
  if (!wall) return [error("unknown_wall", id, location.wall)];
  const height = wallHeight(found.floor, found.room, location.wall);
  const isTooHigh = location.height !== undefined && location.height > height;
  const isOutside = location.offset > wall.length || isTooHigh;
  if (isOutside) return [error("outside_wall", id)];
  return location.height === undefined ? [warning("no_height", id)] : [];
}

function checkPower(house: House): Issue[] {
  const devices = indexDevices(house.devices);
  return house.devices.flatMap((device) => {
    const references = [device.power_from, ...device.controlled_by].filter(
      (reference) => reference !== undefined,
    );
    const referenceIssues = references.flatMap((reference) =>
      checkReference(devices, device.id, reference),
    );
    return [
      ...referenceIssues,
      ...checkChannelGiven(devices, device),
      ...checkChain(devices, device),
    ];
  });
}

function checkReference(devices: Map<string, Device>, subject: string, reference: string): Issue[] {
  const { id, channel } = parseReference(reference);
  const target = devices.get(id);
  if (!target) return [error("unknown_reference", subject, reference)];
  const isChannelMissing = channel !== undefined && channel > (target.channels ?? 0);
  return isChannelMissing ? [error("unknown_channel", subject, reference)] : [];
}

/** "Fed by the actuator" is ambiguous when the actuator has several channels. */
function checkChannelGiven(devices: Map<string, Device>, device: Device): Issue[] {
  if (!device.power_from) return [];
  const { id, channel } = parseReference(device.power_from);
  const hasChannels = devices.get(id)?.channels !== undefined;
  const isAmbiguous = hasChannels && channel === undefined;
  return isAmbiguous ? [error("missing_channel", device.id, device.power_from)] : [];
}

function checkChain(devices: Map<string, Device>, device: Device): Issue[] {
  const { steps, end } = traceToSupply(devices, device);
  if (end === "loop") return [error("chain_loop", device.id)];
  if (end === "unknown_reference") return [];

  const isAllowedWithoutPower = !device.power_from && POWER_OPTIONAL.has(device.type);
  if (isAllowedWithoutPower) return [];
  if (end === "open") return [warning("chain_open", device.id, steps.at(-1)?.device.id)];

  const isProtected = findCircuit(devices, device) !== undefined;
  const needsProtection = !BEFORE_PROTECTION.has(device.type);
  return needsProtection && !isProtected ? [error("no_overcurrent_protection", device.id)] : [];
}

function checkCables(house: House): Issue[] {
  const devices = indexDevices(house.devices);
  const cableIssues = house.cables.flatMap((cable) => checkCable(house, devices, cable));
  const powerCables = house.cables.filter((cable) => !isSignalCable(devices, cable));
  const connected = new Set(powerCables.map((cable) => parseReference(cable.to).id));
  const reached = addFrameNeighbours(house.devices, connected);
  const withoutCable = house.devices
    .filter((device) => needsCable(device) && !reached.has(device.id))
    .map((device) => warning("no_cable", device.id, device.power_from));
  return [...cableIssues, ...withoutCable];
}

/** Sockets side by side in one frame share the cable that arrives at one of them. */
function addFrameNeighbours(devices: Device[], connected: ReadonlySet<string>): Set<string> {
  const reached = new Set(connected);
  const queue = devices.filter((device) => connected.has(device.id));
  for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
    const source = next;
    const neighbours = devices.filter(
      (device) => !reached.has(device.id) && isInSameFrame(source, device),
    );
    for (const neighbour of neighbours) reached.add(neighbour.id);
    queue.push(...neighbours);
  }
  return reached;
}

function isInSameFrame(first: Device, second: Device): boolean {
  const own = first.location;
  const other = second.location;
  if (!own || !other || !("wall" in own) || !("wall" in other)) return false;
  const isSameWall = own.room === other.room && own.wall === other.wall;
  const isNextTo = Math.abs(own.offset - other.offset) <= MAX_FRAME_PITCH_CM;
  return isSameWall && isNextTo && own.height === other.height;
}

/** Wiring inside a panel is not documented as a cable. */
function needsCable(device: Device): boolean {
  const isInsidePanel = device.location !== undefined && "panel" in device.location;
  return device.power_from !== undefined && !isInsidePanel;
}

function checkCable(house: House, devices: Map<string, Device>, cable: Cable): Issue[] {
  const panelIds = new Set(house.panels.map((panel) => panel.id));
  const references = [cable.from, cable.to]
    .filter((reference) => !panelIds.has(reference))
    .flatMap((reference) => checkReference(devices, cable.id, reference));
  if (references.length > 0) return references;

  const isUnknownFloor =
    cable.route !== undefined && !house.floors.some((floor) => floor.id === cable.route?.floor);
  if (isUnknownFloor) return [error("unknown_reference", cable.id, cable.route?.floor)];

  if (isSignalCable(devices, cable)) return [];
  const target = devices.get(parseReference(cable.to).id);
  if (!target?.power_from) return [];
  const isConsistent =
    target.power_from === cable.from || isFromFeedingPanel(devices, cable.from, target);
  return isConsistent ? [] : [error("cable_contradicts_chain", cable.id, target.power_from)];
}

/**
 * A cable may start at the panel that feeds the device, or at another device of the same panel:
 * with several cores, some only pass through a socket on their way to the next device.
 */
function isFromFeedingPanel(devices: Map<string, Device>, from: string, target: Device): boolean {
  const panelId = findFeedingPanel(devices, target);
  if (panelId === undefined) return false;
  const source = devices.get(parseReference(from).id);
  if (!source) return from === panelId;
  const isInsidePanel = source.location !== undefined && "panel" in source.location;
  return !isInsidePanel && findFeedingPanel(devices, source) === panelId;
}

function isSignalCable(devices: Map<string, Device>, cable: Cable): boolean {
  const source = devices.get(parseReference(cable.from).id);
  return source !== undefined && SIGNAL_SOURCES.has(source.type);
}

function checkDesigns(house: House): Issue[] {
  const roomIds = house.designs.map((design) => design.room);
  return house.designs.flatMap((design, index) => {
    const found = findRoom(house, design.room);
    if (!found) return [error("unknown_room", "design", design.room)];
    const { room } = found;
    const isRepeated = roomIds.indexOf(design.room) !== index;
    const repeated = isRepeated ? [error("duplicate_design", design.room)] : [];
    const looks = [design, ...design.variants];
    const walls = [...new Set(looks.flatMap((look) => Object.keys(look.walls)))]
      .filter((letter) => letter !== "default" && !findWall(room, letter))
      .map((letter) => error("unknown_wall", design.room, letter));
    const furniture = looks
      .flatMap((look) => look.furniture)
      .filter((piece) => !isInside(fromFirstCorner(room, piece.position), room.corners))
      .map((piece) => warning("outside_room", piece.name ?? piece.type, design.room));
    const sockets = looks
      .flatMap((look) => look.furniture)
      .filter((piece) => SIDE_NAMES.some((name) => hasSocketOutside(piece, name)))
      .map((piece) => warning("outside_wall", piece.name ?? piece.type));
    return [...repeated, ...walls, ...furniture, ...sockets];
  });
}

function hasSocketOutside(piece: Furniture, side: SideName): boolean {
  return sideOf(piece, side).sockets.some((socket) => !isOnDrywall(piece, socket));
}

function checkAssets(house: House, assets: ReadonlySet<string>): Issue[] {
  const photos = [...house.panels, ...house.devices, ...house.cables].flatMap((item) =>
    item.photos.map((file) => ({ subject: item.id, file })),
  );
  const textures = house.designs.flatMap((design) =>
    [design, ...design.variants]
      .flatMap(({ floor, walls, furniture }) => [
        floor,
        ...Object.values(walls),
        ...furniture.flatMap(finishesOf),
      ])
      .flatMap(imageOf)
      .map((file) => ({ subject: design.room, file })),
  );
  return [...photos, ...textures]
    .filter(({ file }) => !assets.has(file))
    .map(({ subject, file }) => error("missing_asset", subject, file));
}

function imageOf(finish: Finish | undefined): string[] {
  return finish?.type === "image" ? [finish.file] : [];
}
