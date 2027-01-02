/** Signs for devices and panels, the same in the sketches and in the legend. */
import type { RoomItem } from "../../house/roomItems.ts";
import type { System } from "../../house/schema.ts";
import { SYSTEM_COLORS } from "../../texts/systemColors.ts";
import { INK, type Pdf } from "./page.ts";

/** Smaller signs could not be told apart on paper. */
const MIN_SIGN = 8;
const PANEL_COLOR = "#5b6a70";

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** What is needed to draw a sign; the legend has no real item. */
export type SignItem = Pick<RoomItem, "type" | "mounting"> & { system: System };

/** @param pointsPerCm scale of the sketch, so that large things keep their true size */
export function signBox(item: SignItem, x: number, y: number, pointsPerCm: number): Box {
  const [widthCm, heightCm] = sizeOf(item);
  const width = Math.max(MIN_SIGN, widthCm * pointsPerCm);
  const height = Math.max(MIN_SIGN, heightCm * pointsPerCm);
  return { x: x - width / 2, y: y - height / 2, width, height };
}

export function drawSign(pdf: Pdf, item: SignItem, box: Box): void {
  const color = item.type === "panel" ? PANEL_COLOR : SYSTEM_COLORS[item.system];
  pdf.save().lineWidth(0.9).strokeColor(color).fillColor("#ffffff");
  if (item.mounting === "under_plaster") drawHidden(pdf, box);
  else drawVisible(pdf, item.type, box, color);
  pdf.restore();
}

/** Nothing of it can be seen in the room. */
function drawHidden(pdf: Pdf, { x, y, width, height }: Box): void {
  pdf.rect(x, y, width, height).dash(2, { space: 1.5 }).fillAndStroke().undash();
  pdf
    .moveTo(x, y)
    .lineTo(x + width, y + height)
    .moveTo(x + width, y)
    .lineTo(x, y + height)
    .stroke();
}

function drawVisible(pdf: Pdf, type: SignItem["type"], box: Box, color: string): void {
  const { x, y, width, height } = box;
  const [middleX, middleY] = [x + width / 2, y + height / 2];
  const radius = Math.min(width, height) / 2;
  if (type === "light" || type === "sensor") {
    pdf.circle(middleX, middleY, radius).fillAndStroke();
    const reach = type === "light" ? radius * Math.SQRT1_2 : 0;
    pdf
      .moveTo(middleX - reach, middleY - reach)
      .lineTo(middleX + reach, middleY + reach)
      .moveTo(middleX + reach, middleY - reach)
      .lineTo(middleX - reach, middleY + reach)
      .stroke();
    if (type === "sensor") pdf.circle(middleX, middleY, radius * 0.35).fill(color);
    return;
  }
  pdf.rect(x, y, width, height).fillAndStroke();
  if (type === "socket") pdf.circle(middleX, middleY, radius * 0.6).stroke();
  if (type === "data_socket") {
    pdf.rect(middleX - radius * 0.5, middleY - radius * 0.3, radius, radius * 0.6).fill(color);
  }
  if (type === "switch") {
    pdf
      .moveTo(x, y + height)
      .lineTo(x + width, y)
      .stroke();
  }
  if (type === "panel" || type === "shutter") {
    for (const share of [0.33, 0.66]) {
      pdf
        .moveTo(x, y + height * share)
        .lineTo(x + width, y + height * share)
        .stroke();
    }
  }
}

function sizeOf({ type }: SignItem): [width: number, height: number] {
  if (type === "panel") return [28, 28];
  if (type === "shutter") return [40, 10];
  return [7, 7];
}

/** Line of a cable: solid if its path is known, dashed if it is assumed. */
export function strokeCable(pdf: Pdf, system: System, isAssumed: boolean): void {
  pdf.lineWidth(1.3).strokeColor(SYSTEM_COLORS[system]);
  if (isAssumed) pdf.dash(4, { space: 2.5 });
  pdf.stroke().undash().strokeColor(INK);
}
