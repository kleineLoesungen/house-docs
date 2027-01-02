/** Finds the dimensions that belong to a selection in the 3D view. */
import { findRoom, type House } from "../house/house.ts";
import {
  type Measurement,
  measureOnSurface,
  measureOnWall,
  measurePiece,
  measureWall,
} from "../house/measure.ts";
import type { Floor, Room, RoomDesign } from "../house/schema.ts";
import { TYPICAL_PANEL_HEIGHT_CM, typicalHeightOf } from "../house/typicalHeights.ts";
import { UI } from "../texts/de.ts";
import { deviceName } from "../texts/names.ts";
import { pieceLabel } from "./design/pieceEditor.ts";
import type { Selection } from "./design/selection.ts";

export interface Measured {
  floor: Floor;
  title: string;
  measurement: Measurement;
}

/** @returns undefined for cables and for devices without a place of their own in a room */
export function measureDeviceOrPanel(house: House, id: string): Measured | undefined {
  const panel = house.panels.find((candidate) => candidate.id === id);
  const device = house.devices.find((candidate) => candidate.id === id);
  const location = panel?.location ?? device?.location;
  if (!location || !("room" in location)) return undefined;
  const found = findRoom(house, location.room);
  if (!found) return undefined;

  const { floor, room } = found;
  const drawnHeight = device ? typicalHeightOf(device.type) : TYPICAL_PANEL_HEIGHT_CM;
  const measurement =
    "wall" in location
      ? measureOnWall(floor, room, location, location.height ?? drawnHeight)
      : measureOnSurface(floor, room, location);
  const title = device ? deviceName(device) : (panel?.name ?? id);
  return measurement && { floor, title, measurement };
}

/** @returns undefined for the floor and for "all walls" */
export function measureSelection(
  floor: Floor,
  room: Room,
  design: RoomDesign,
  selection: Selection,
): Measured | undefined {
  if (selection.kind === "piece") {
    const piece = design.furniture[selection.index];
    return piece && { floor, title: pieceLabel(piece), measurement: measurePiece(room, piece) };
  }
  const measurement = measureWall(floor, room, selection.surface);
  const title = UI.measure.wallTitle(selection.surface, room.name);
  return measurement && { floor, title, measurement };
}
