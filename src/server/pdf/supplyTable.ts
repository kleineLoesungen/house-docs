/** Table that sums up for a room how everything is connected to the supply. */
import type { House } from "../../house/house.ts";
import {
  indexDevices,
  isPowerAssumed,
  OVERCURRENT_PROTECTION,
  type PowerStep,
} from "../../house/power.ts";
import { type SupplyPath, type SupplyStop, supplyPathsOf } from "../../house/supplyPath.ts";
import { PDF_TEXTS, UI } from "../../texts/de.ts";
import { deviceName } from "../../texts/names.ts";
import { CONTENT_WIDTH, MUTED, type PageFlow } from "./page.ts";

const DEVICES_WIDTH = 130;
/** Heading, hint and the first rows stay together. */
const MIN_SPACE = 120;

export function drawSupplyTable(flow: PageFlow, house: House, ids: string[]): void {
  const paths = supplyPathsOf(house, ids);
  if (paths.length === 0) return;
  flow.ensure(MIN_SPACE);
  flow.paragraph(PDF_TEXTS.supply, { size: 11, bold: true });
  flow.paragraph(PDF_TEXTS.supplyHint, { size: 8.5, color: MUTED });
  flow.table(
    [
      { title: PDF_TEXTS.supplyDevices, width: DEVICES_WIDTH },
      { title: PDF_TEXTS.supplyPath, width: CONTENT_WIDTH - DEVICES_WIDTH },
    ],
    paths.map((path) => [membersText(path), pathText(house, path)]),
  );
  flow.y += 12;
}

function membersText({ members }: SupplyPath): string {
  return members
    .map(({ device, via }) => (via ? PDF_TEXTS.via(device.id, via.id) : device.id))
    .join(", ");
}

function pathText(house: House, { members, stops, end }: SupplyPath): string {
  const devices = indexDevices(house.devices);
  const text = stops.map((stop) => stopText(house, stop)).join(" → ");
  const isSignal = stops.every(({ steps }) => steps.length === 0);
  const isOpen = end !== "supply" && !isSignal;
  const isAssumed = members.some(({ device }) => isPowerAssumed(devices, device));
  return [text, isOpen ? PDF_TEXTS.supplyOpen : "", isAssumed ? `(${PDF_TEXTS.assumed})` : ""]
    .filter(Boolean)
    .join(" ");
}

/** "[NYM-J 5x1,5] Raumverteiler Bad: Ader braun" */
function stopText(house: House, { place, steps, cable }: SupplyStop): string {
  const panel = house.panels.find(({ id }) => id === place);
  const names = steps.map(stepText).join(", ");
  const where = panel ? [panel.name, names].filter(Boolean).join(": ") : names || place;
  return cable ? `[${cable.type ?? UI.cable}] ${where}` : where;
}

/** Short on purpose: the id is what is written on the label in the cabinet. */
function stepText({ device, channel }: PowerStep): string {
  if (device.type === "actuator") {
    return channel === undefined ? device.id : `${device.id} ${UI.details.channel(channel)}`;
  }
  if (OVERCURRENT_PROTECTION.has(device.type)) {
    return [device.id, device.rating].filter(Boolean).join(" ");
  }
  return deviceName(device);
}
