/** Small plan of a room that shows which letter belongs to which wall, and what is on the ceiling. */
import {
  fromFirstCorner,
  openingsInWall,
  pointOnWall,
  resolveOpening,
  wallsOf,
} from "../../house/geometry.ts";
import type { House } from "../../house/house.ts";
import { indexDevices } from "../../house/power.ts";
import type { Floor, PlanPoint, Room } from "../../house/schema.ts";
import { systemOf, systemOfCable } from "../../house/system.ts";
import type { RoomSheet } from "../../house/wallSheet.ts";
import { BOLD_FONT, INK, MUTED, type Pdf } from "./page.ts";
import { type Box, drawSign, signBox, strokeCable } from "./signs.ts";
import { drawLabels } from "./wallDrawing.ts";

const LETTER_DISTANCE = 9;
const LETTER_SPACE = 16;
/** Shorter sides have no space for a letter of their own. */
const MIN_LETTER_SIDE = 7;

export function drawRoomPlan(pdf: Pdf, house: House, sheet: RoomSheet, frame: Box): void {
  const { room, floor } = sheet;
  const xs = room.corners.map(([x]) => x);
  const ys = room.corners.map(([, y]) => y);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const perCm = Math.min(
    (frame.width - 2 * LETTER_SPACE) / (Math.max(...xs) - left),
    (frame.height - 2 * LETTER_SPACE) / (Math.max(...ys) - top),
  );
  const toPaper = ([x, y]: PlanPoint): [number, number] => [
    frame.x + LETTER_SPACE + (x - left) * perCm,
    frame.y + LETTER_SPACE + (y - top) * perCm,
  ];

  outline(pdf, room, toPaper);
  pdf.fill("#fbf8f3");
  pdf.save();
  outline(pdf, room, toPaper);
  pdf.clip();
  drawCables(pdf, house, floor, toPaper);
  pdf.restore();
  outline(pdf, room, toPaper);
  pdf.lineWidth(2).strokeColor(INK).stroke();
  drawOpenings(pdf, floor, room, toPaper);
  drawLetters(pdf, room, toPaper, perCm);

  const signs = sheet.otherItems.flatMap((item) => {
    const { location } = item;
    if ("wall" in location) return [];
    const place = "ceiling" in location ? location.ceiling : location.floor;
    const [x, y] = toPaper(fromFirstCorner(room, place));
    const device = house.devices.find(({ id }) => id === item.id);
    const sign = { ...item, system: device ? systemOf(device) : ("power" as const) };
    return [{ sign, text: item.id, box: signBox(sign, x, y, perCm) }];
  });
  for (const { sign, box } of signs) drawSign(pdf, sign, box);
  drawLabels(pdf, frame, signs);
}

function outline(pdf: Pdf, room: Room, toPaper: (point: PlanPoint) => [number, number]): void {
  const points = room.corners.map(toPaper);
  pdf.polygon(...points);
}

/** Cables inside the walls are hidden by the outline; what remains runs through ceiling or floor. */
function drawCables(
  pdf: Pdf,
  house: House,
  floor: Floor,
  toPaper: (point: PlanPoint) => [number, number],
): void {
  const devices = indexDevices(house.devices);
  for (const cable of house.cables) {
    const { route } = cable;
    if (route?.floor !== floor.id) continue;
    route.points.forEach(([x, y], index) => {
      const [paperX, paperY] = toPaper([x, y]);
      if (index === 0) pdf.moveTo(paperX, paperY);
      else pdf.lineTo(paperX, paperY);
    });
    strokeCable(pdf, systemOfCable(devices, cable), route.certainty === "assumed");
  }
}

function drawOpenings(
  pdf: Pdf,
  floor: Floor,
  room: Room,
  toPaper: (point: PlanPoint) => [number, number],
): void {
  const resolved = floor.openings
    .map((opening) => resolveOpening(floor, opening))
    .filter((opening) => opening !== undefined);
  for (const wall of wallsOf(room.corners)) {
    for (const { type, x, width } of openingsInWall(resolved, room.id, wall.letter)) {
      pdf
        .moveTo(...toPaper(pointOnWall(wall, x)))
        .lineTo(...toPaper(pointOnWall(wall, x + width)))
        .lineWidth(type === "window" ? 1.4 : 2.6)
        .strokeColor(type === "window" ? "#9cc4d3" : "#ffffff")
        .stroke();
    }
  }
}

function drawLetters(
  pdf: Pdf,
  room: Room,
  toPaper: (point: PlanPoint) => [number, number],
  perCm: number,
): void {
  pdf.font(BOLD_FONT).fontSize(8).fillColor(MUTED);
  for (const wall of wallsOf(room.corners)) {
    if (wall.length * perCm < MIN_LETTER_SIDE) continue;
    const [x, y] = toPaper(pointOnWall(wall, wall.length / 2));
    pdf.text(
      wall.letter,
      x - wall.inward[0] * LETTER_DISTANCE - 6,
      y - wall.inward[1] * LETTER_DISTANCE - 4,
      { width: 12, align: "center", lineBreak: false },
    );
  }
}
