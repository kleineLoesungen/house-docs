/** Markers for devices and panels, and the known or assumed paths of cables. */
import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshLambertMaterial,
  SphereGeometry,
  Vector3,
} from "three";
import type { Relation } from "../../house/dependencies.ts";
import { findWall, fromFirstCorner, pointOnWall } from "../../house/geometry.ts";
import type {
  Cable,
  Device,
  DeviceType,
  Floor,
  Panel,
  Room,
  System,
  WallLocation,
} from "../../house/schema.ts";
import { systemOf } from "../../house/system.ts";
import { TYPICAL_PANEL_HEIGHT_CM, typicalHeightOf } from "../../house/typicalHeights.ts";
import { SYSTEM_COLORS } from "../../texts/systemColors.ts";
import { RELATION_COLORS } from "./relationColors.ts";

/** Something in the scene that can be clicked and highlighted. */
export interface Marker {
  id: string;
  group: Group;
  hitTarget: Mesh[];
  setHighlight(state: Highlight): void;
}

/** "faded" steps back while something else is selected. */
export type Highlight = "none" | "faded" | "selected" | Relation;

const SELECTED_SCALE = 1.7;
const RELATED_SCALE = 1.3;
const FADED_MARKER_OPACITY = 0.3;
const FADED_CABLE_OPACITY = 0.12;
/** Larger than the marker itself so that it can be hit with a finger. */
const HIT_RADIUS_CM = 16;
const CABLE_RADIUS_CM = 1.4;
const CABLE_HIT_RADIUS_CM = 6;
const DASH_CM = 12;
const GAP_CM = 9;
/** Large enough to recognise the cross of an end that lies under the plaster. */
const HIDDEN_END_SIZE_CM = 11;
const HIDDEN_BAR_CM = 1.3;
/** Two halves of a double socket are 7.1 cm apart, so that each stays visible on its own. */
export const SOCKET_SIZE_CM = 6.6;

const MARKER_COLORS: Partial<Record<DeviceType, string>> = {
  /** Like smart home, but its cable may carry mains voltage. */
  switch: SYSTEM_COLORS.smart_home,
  light: "#e0a100",
  shutter: "#2b8f7b",
  appliance: "#a4502a",
};
/** Lighter than cabinets, because only a flat cover in the wall is visible. */
const ROOM_PANEL_COLOR = "#a3abae";
const CABINET_COLOR = "#5b6a70";

/** Devices without a location in this room, for example inside a panel, have no marker. */
export function buildDeviceMarker(device: Device, room: Room, floor: Floor): Marker | undefined {
  const { location } = device;
  if (!location || "panel" in location) return undefined;

  const material = new MeshLambertMaterial({
    color: MARKER_COLORS[device.type] ?? SYSTEM_COLORS[systemOf(device)],
  });
  const group = new Group();
  if ("wall" in location) {
    if (!placeOnWall(group, room, location, typicalHeightOf(device.type))) return undefined;
    if (device.mounting === "under_plaster") {
      group.add(...crossedFrame(HIDDEN_END_SIZE_CM, material));
    } else {
      const [width, height] = plateSize(device.type);
      const plate = new Mesh(new BoxGeometry(width, height, 3), material);
      plate.position.z = 1.5;
      group.add(plate);
    }
  } else {
    const isCeiling = "ceiling" in location;
    const [x, y] = fromFirstCorner(room, isCeiling ? location.ceiling : location.floor);
    group.position.set(x, isCeiling ? floor.height - 12 : 4, y);
    group.add(new Mesh(new SphereGeometry(device.type === "light" ? 11 : 7, 20, 14), material));
  }
  return createMarker(device.id, group, material);
}

export function buildPanelMarker(
  { id, location, mounting }: Panel,
  room: Room,
  isRoomPanel: boolean,
): Marker | undefined {
  const group = new Group();
  if (!placeOnWall(group, room, location, TYPICAL_PANEL_HEIGHT_CM)) return undefined;
  const color = isRoomPanel ? ROOM_PANEL_COLOR : CABINET_COLOR;
  const material = new MeshLambertMaterial({ color });
  // Room panels are small and sit flush in the wall, only their cover is visible.
  const [width, height, depth] = isRoomPanel ? [28, 28, 2] : [55, 80, 12];
  if (mounting === "under_plaster") {
    material.color.set(CABINET_COLOR);
    group.add(...crossedFrame(width, material));
  } else {
    const cabinet = new Mesh(new BoxGeometry(width, height, depth), material);
    cabinet.position.z = depth / 2;
    group.add(cabinet);
  }
  return createMarker(id, group, material, width * 0.7);
}

/** Known paths are solid, assumed ones dashed. Both shine through walls. */
export function buildCableMarker(cable: Cable, system: System): Marker | undefined {
  if (!cable.route) return undefined;
  const normalColor = new Color(SYSTEM_COLORS[system]);
  const material = new MeshLambertMaterial({
    color: normalColor,
    emissive: normalColor,
    emissiveIntensity: 0.4,
    depthTest: false,
    transparent: true,
  });
  const group = new Group();
  const hitTarget: Mesh[] = [];
  const points = cable.route.points.map(([x, y, height]) => new Vector3(x, height, y));
  points.slice(1).forEach((end, index) => {
    const start = points[index] ?? end;
    const pieces =
      cable.route?.certainty === "known" ? [[start, end] as const] : dashes(start, end);
    for (const [from, to] of pieces) {
      const piece = rod(from, to, CABLE_RADIUS_CM, material);
      piece.renderOrder = 1;
      group.add(piece);
    }
    hitTarget.push(invisible(rod(start, end, CABLE_HIT_RADIUS_CM, material)));
  });
  group.add(...hitTarget);

  const setHighlight = (state: Highlight): void => {
    const color = highlightColor(state) ?? normalColor;
    material.color.copy(color);
    material.emissive.copy(color);
    material.opacity = state === "faded" ? FADED_CABLE_OPACITY : 1;
  };
  return { id: cable.id, group, hitTarget, setHighlight };
}

/** An open square with a cross, flat on the wall: there is something here, but nothing to see. */
function crossedFrame(size: number, material: MeshLambertMaterial): Mesh[] {
  const half = (size - HIDDEN_BAR_CM) / 2;
  const bar = (length: number, x: number, y: number, angle: number): Mesh => {
    const mesh = new Mesh(new BoxGeometry(length, HIDDEN_BAR_CM, 1), material);
    mesh.position.set(x, y, 0.5);
    mesh.rotation.z = angle;
    return mesh;
  };
  const diagonal = half * 2 * Math.SQRT2;
  return [
    bar(size, 0, half, 0),
    bar(size, 0, -half, 0),
    bar(size, half, 0, Math.PI / 2),
    bar(size, -half, 0, Math.PI / 2),
    bar(diagonal, 0, 0, Math.PI / 4),
    bar(diagonal, 0, 0, -Math.PI / 4),
  ];
}

function plateSize(type: DeviceType): [width: number, height: number] {
  if (type === "socket" || type === "data_socket") return [SOCKET_SIZE_CM, SOCKET_SIZE_CM];
  return [type === "shutter" ? 40 : 12, 12];
}

/** Local z then points into the room and local y upwards. */
function placeOnWall(
  group: Group,
  room: Room,
  location: WallLocation,
  typicalHeight: number,
): boolean {
  const wall = findWall(room, location.wall);
  if (!wall) return false;
  const [x, y] = pointOnWall(wall, location.offset);
  group.position.set(x, location.height ?? typicalHeight, y);
  group.rotation.y = Math.atan2(wall.inward[0], wall.inward[1]);
  return true;
}

function createMarker(
  id: string,
  group: Group,
  material: MeshLambertMaterial,
  hitRadius = HIT_RADIUS_CM,
): Marker {
  const hitSphere = invisible(new Mesh(new SphereGeometry(hitRadius, 8, 6), material));
  group.add(hitSphere);
  const normalColor = material.color.clone();
  const setHighlight = (state: Highlight): void => {
    const color = highlightColor(state);
    const isHighlighted = color !== undefined;
    material.color.copy(color ?? normalColor);
    material.emissive.copy(color ?? normalColor);
    material.emissiveIntensity = isHighlighted ? 0.4 : 0;
    material.opacity = state === "faded" ? FADED_MARKER_OPACITY : 1;
    // Highlighted markers stay visible behind walls, otherwise the chain would have gaps.
    material.depthTest = !isHighlighted;
    material.transparent = state !== "none";
    material.needsUpdate = true;
    group.scale.setScalar(scaleFor(state));
  };
  setHighlight("none");
  return { id, group, hitTarget: [hitSphere], setHighlight };
}

/** @returns undefined if the thing keeps its own color */
function highlightColor(state: Highlight): Color | undefined {
  return state === "none" || state === "faded" ? undefined : new Color(RELATION_COLORS[state]);
}

function scaleFor(state: Highlight): number {
  if (state === "selected") return SELECTED_SCALE;
  return state === "none" || state === "faded" ? 1 : RELATED_SCALE;
}

function invisible(mesh: Mesh): Mesh {
  mesh.visible = false;
  return mesh;
}

function rod(from: Vector3, to: Vector3, radius: number, material: MeshLambertMaterial): Mesh {
  const direction = to.clone().sub(from);
  const mesh = new Mesh(new CylinderGeometry(radius, radius, direction.length(), 8), material);
  mesh.position.copy(from).add(to).multiplyScalar(0.5);
  // Cylinders stand upright by default.
  mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), direction.normalize());
  return mesh;
}

function dashes(from: Vector3, to: Vector3): (readonly [Vector3, Vector3])[] {
  const length = from.distanceTo(to);
  const count = Math.max(1, Math.ceil(length / (DASH_CM + GAP_CM)));
  return Array.from({ length: count }, (_, index) => {
    const start = index * (DASH_CM + GAP_CM);
    const end = Math.min(start + DASH_CM, length);
    return [from.clone().lerp(to, start / length), from.clone().lerp(to, end / length)] as const;
  });
}
