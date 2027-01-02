/** Sketch of one wall, seen from inside the room, with rulers along the floor and the left corner. */
import type { House } from "../../house/house.ts";
import { systemOf } from "../../house/system.ts";
import type { CableRun, WallItem, WallSheet } from "../../house/wallSheet.ts";
import { PDF_TEXTS } from "../../texts/de.ts";
import { CONTENT_WIDTH, FONT, HAIR, INK, MUTED, type Pdf } from "./page.ts";
import { type Box, drawSign, type SignItem, signBox, strokeCable } from "./signs.ts";

const POINTS_PER_CM = 72 / 2.54;
const SCALES = [30, 40, 50, 75, 100, 150, 200];
/** A wall without anything on it only has to be recognised. */
const SCALES_OF_EMPTY_WALL = [75, 100, 150, 200];
const RULER_WIDTH = 26;
const RULER_HEIGHT = 16;
const TICK_CM = 50;
const LABEL_CM = 100;
const LABEL_SIZE = 6.5;
const LABEL_HEIGHT = 7;
/** Pieces shorter than this run through the wall instead of along it. */
const CROSSING_CM = 1;

export function isEmptyWall({ items, runs }: WallSheet): boolean {
  return items.length === 0 && runs.length === 0;
}

/** One centimetre on paper stands for this many in the house. */
export function wallScale(sheet: WallSheet): number {
  const fits = (scale: number): boolean =>
    (sheet.length / scale) * POINTS_PER_CM <= CONTENT_WIDTH - RULER_WIDTH - 8;
  return (isEmptyWall(sheet) ? SCALES_OF_EMPTY_WALL : SCALES).find(fits) ?? 200;
}

/** Space for the sketch with its rulers. */
export function wallDrawingSize(sheet: WallSheet): { width: number; height: number } {
  const perCm = POINTS_PER_CM / wallScale(sheet);
  return {
    width: sheet.length * perCm + RULER_WIDTH + 8,
    height: sheet.height * perCm + RULER_HEIGHT + 6,
  };
}

/** Draws at the given place and leaves the flow where it is. */
export function drawWall(pdf: Pdf, house: House, sheet: WallSheet, x: number, y: number): void {
  const perCm = POINTS_PER_CM / wallScale(sheet);
  const area: Box = {
    x: x + RULER_WIDTH,
    y,
    width: sheet.length * perCm,
    height: sheet.height * perCm,
  };
  const toPaper = ([along, up]: [number, number]): [number, number] => [
    area.x + along * perCm,
    area.y + area.height - up * perCm,
  ];

  pdf.rect(area.x, area.y, area.width, area.height).fill("#fbf8f3");
  drawOpenings(pdf, sheet, toPaper, perCm);
  for (const run of sheet.runs) drawRun(pdf, run, toPaper);
  const signs = sheet.items.map((wallItem) => {
    const item = signItem(house, wallItem);
    const [x, y] = toPaper([wallItem.offset, wallItem.height]);
    return { wallItem, item, box: signBox(item, x, y, perCm) };
  });
  for (const { item, box } of signs) drawSign(pdf, item, box);
  pdf.rect(area.x, area.y, area.width, area.height).lineWidth(1.2).strokeColor(INK).stroke();
  drawRulers(pdf, sheet, area, perCm);
  drawLabels(
    pdf,
    area,
    signs.map(({ wallItem, box }) => ({ text: wallItem.item.id, box })),
  );
}

function signItem(house: House, { item }: WallItem): SignItem {
  const device = house.devices.find(({ id }) => id === item.id);
  return { ...item, system: device ? systemOf(device) : "power" };
}

function drawOpenings(
  pdf: Pdf,
  { openings }: WallSheet,
  toPaper: (point: [number, number]) => [number, number],
  perCm: number,
): void {
  for (const { type, x, y, width, height } of openings) {
    const [left, top] = toPaper([x, y + height]);
    pdf.rect(left, top, width * perCm, height * perCm).lineWidth(0.8);
    pdf.fillAndStroke(type === "window" ? "#e3eef2" : "#ffffff", MUTED);
    pdf
      .font(FONT)
      .fontSize(7)
      .fillColor(MUTED)
      .text(PDF_TEXTS.openings[type], left, top + 3, {
        width: width * perCm,
        height: 8,
        align: "center",
        ellipsis: true,
      });
  }
}

function drawRun(
  pdf: Pdf,
  { from, to, system, isAssumed }: CableRun,
  toPaper: (point: [number, number]) => [number, number],
): void {
  const isCrossing = Math.hypot(to[0] - from[0], to[1] - from[1]) < CROSSING_CM;
  const [x, y] = toPaper(from);
  if (isCrossing) pdf.circle(x, y, 2.2);
  else pdf.moveTo(x, y).lineTo(...toPaper(to));
  strokeCable(pdf, system, isAssumed);
}

function drawRulers(pdf: Pdf, sheet: WallSheet, area: Box, perCm: number): void {
  const bottom = area.y + area.height;
  pdf.font(FONT).fontSize(6.5).fillColor(MUTED).lineWidth(0.5).strokeColor(MUTED);
  for (const along of ticks(sheet.length)) {
    const x = area.x + along * perCm;
    const isLabelled = along % LABEL_CM === 0;
    pdf
      .moveTo(x, bottom)
      .lineTo(x, bottom + (isLabelled ? 5 : 3))
      .stroke();
    if (isLabelled)
      pdf.text(String(along), x - 15, bottom + 6, { width: 30, align: "center", lineBreak: false });
  }
  for (const up of ticks(sheet.height)) {
    const y = bottom - up * perCm;
    const isLabelled = up % LABEL_CM === 0;
    pdf
      .moveTo(area.x, y)
      .lineTo(area.x - (isLabelled ? 5 : 3), y)
      .stroke();
    if (isLabelled)
      pdf.text(String(up), area.x - RULER_WIDTH - 6, y - 3, {
        width: RULER_WIDTH,
        align: "right",
        lineBreak: false,
      });
  }
  // Faint lines help to read the height of a cable in the middle of the wall.
  pdf.strokeColor(HAIR).lineWidth(0.3);
  for (const up of ticks(sheet.height).filter((value) => value % LABEL_CM === 0 && value > 0)) {
    const y = bottom - up * perCm;
    pdf
      .moveTo(area.x, y)
      .lineTo(area.x + area.width, y)
      .dash(1, { space: 3 })
      .stroke()
      .undash();
  }
}

function ticks(length: number): number[] {
  return Array.from({ length: Math.floor(length / TICK_CM) + 1 }, (_, index) => index * TICK_CM);
}

/** Puts each id next to its sign where it covers neither another id nor another sign. */
export function drawLabels(pdf: Pdf, area: Box, labels: { text: string; box: Box }[]): void {
  pdf.font(FONT).fontSize(LABEL_SIZE);
  const taken = labels.map(({ box }) => box);
  for (const { text, box } of labels) {
    const width = pdf.widthOfString(text) + 2;
    const candidates = labelPlaces(box, width);
    const free = candidates.find(
      (place) => isWithin(area, place) && !taken.some((other) => overlaps(place, other)),
    );
    const place = free ?? candidates[0];
    if (!place) continue;
    taken.push(place);
    const [middleX, middleY] = [box.x + box.width / 2, box.y + box.height / 2];
    const isFar = Math.abs(place.y - box.y) > box.height + LABEL_HEIGHT;
    if (isFar) {
      const edge = place.y < box.y ? place.y + LABEL_HEIGHT : place.y;
      pdf
        .moveTo(middleX, middleY + Math.sign(edge - middleY) * (box.height / 2))
        .lineTo(place.x + width / 2, edge)
        .lineWidth(0.4)
        .strokeColor(MUTED)
        .stroke();
    }
    pdf.rect(place.x, place.y, place.width, place.height).fillOpacity(0.8).fill("#ffffff");
    pdf.fillOpacity(1).fillColor(INK);
    pdf.text(text, place.x + 1, place.y + 1, { lineBreak: false });
  }
}

function labelPlaces(box: Box, width: number): Box[] {
  const centred = box.x + box.width / 2 - width / 2;
  const at = (x: number, y: number): Box => ({ x, y, width, height: LABEL_HEIGHT });
  const middle = box.y + box.height / 2 - LABEL_HEIGHT / 2;
  const above = (step: number) => box.y - 1 - LABEL_HEIGHT * step;
  const below = (step: number) => box.y + box.height + 1 + LABEL_HEIGHT * (step - 1);
  return [
    at(centred, above(1)),
    at(centred, below(1)),
    at(box.x + box.width + 1, middle),
    at(box.x - width - 1, middle),
    ...[2, 3, 4, 5].flatMap((step) => [at(centred, above(step)), at(centred, below(step))]),
  ];
}

function isWithin(area: Box, place: Box): boolean {
  const isInWidth = place.x >= area.x - 4 && place.x + place.width <= area.x + area.width + 4;
  return isInWidth && place.y >= area.y && place.y + place.height <= area.y + area.height;
}

function overlaps(a: Box, b: Box): boolean {
  const isApartInX = a.x + a.width <= b.x || b.x + b.width <= a.x;
  const isApartInY = a.y + a.height <= b.y || b.y + b.height <= a.y;
  return !isApartInX && !isApartInY;
}
