/** PDF with a sketch of every wall. Each room starts on a new page. */
import PDFDocument from "pdfkit";
import type { House } from "../../house/house.ts";
import { findCircuit, indexDevices, isPowerAssumed } from "../../house/power.ts";
import { compareIds, type RoomItem } from "../../house/roomItems.ts";
import type { Floor, Room } from "../../house/schema.ts";
import {
  describeRoom,
  type RoomSheet,
  type WallItem,
  type WallSheet,
} from "../../house/wallSheet.ts";
import {
  DEVICE_TYPE_NAMES,
  MOUNTING_NAMES,
  PANEL_MOUNTING_NAMES,
  PDF_TEXTS,
  SYSTEM_NAMES,
  UI,
} from "../../texts/de.ts";
import { titleOf } from "../../texts/names.ts";
import {
  BOLD_FONT,
  CONTENT_WIDTH,
  type Column,
  FONT,
  INK,
  MARGIN,
  MUTED,
  PAGE,
  PageFlow,
  type Pdf,
  printable,
} from "./page.ts";
import { drawRoomPlan } from "./roomPlan.ts";
import { drawSign, signBox, strokeCable } from "./signs.ts";
import { drawSupplyTable } from "./supplyTable.ts";
import { drawWall, isEmptyWall, wallDrawingSize, wallScale } from "./wallDrawing.ts";

const PLAN = { width: 270, height: 200 };
/** Shorter offsets in the outline are only listed if there is nothing on them. */
const MIN_WALL_CM = 40;
/** Otherwise the titles of narrow walls would run into each other. */
const MIN_EMPTY_WALL_WIDTH = 110;
const WALL_COLUMNS: Column[] = [
  { title: PDF_TEXTS.columns.id, width: 66 },
  { title: PDF_TEXTS.columns.name, width: 149.28 },
  { title: PDF_TEXTS.columns.offset, width: 62 },
  { title: PDF_TEXTS.columns.height, width: 54 },
  { title: PDF_TEXTS.columns.mounting, width: 92 },
  { title: PDF_TEXTS.columns.circuit, width: 100 },
];

interface Place {
  floor: Floor;
  room: Room;
}

/** @returns undefined if the room does not exist */
export function createWallSheetsPdf(
  house: House,
  createdAt: Date,
  roomId?: string,
): Promise<Buffer> | undefined {
  const places = house.floors
    .flatMap((floor) => floor.rooms.map((room) => ({ floor, room })))
    .filter(({ room }) => roomId === undefined || room.id === roomId);
  if (places.length === 0) return undefined;

  const pdf = new PDFDocument({
    size: "A4",
    // Texts are placed by hand; automatic page breaks would only get in the way.
    margin: 0,
    autoFirstPage: false,
    bufferPages: true,
    lang: "de",
    info: { Title: printable(`${PDF_TEXTS.title} ${house.name}`), CreationDate: createdAt },
  });
  const finished = collect(pdf);
  const titles: string[] = [];
  const startPage = (title: string): void => {
    pdf.addPage();
    titles.push(title);
    drawHeader(pdf, title);
  };
  if (roomId === undefined) startPage(house.name);
  const pageOfRoom = new Map<string, number>();
  for (const place of places) {
    const title = `${place.room.name}, ${place.floor.name}`;
    startPage(title);
    pageOfRoom.set(place.room.id, titles.length);
    pdf.outline.addItem(printable(title));
    drawRoom(new PageFlow(pdf, () => startPage(title)), house, place);
  }
  if (roomId === undefined) {
    pdf.switchToPage(0);
    drawCover(pdf, places, pageOfRoom);
  }
  drawFooters(pdf, house.name, createdAt);
  pdf.end();
  return finished;
}

function collect(pdf: Pdf): Promise<Buffer> {
  const chunks: Buffer[] = [];
  return new Promise((resolve, reject) => {
    pdf.on("data", (chunk: Buffer) => chunks.push(chunk));
    pdf.on("end", () => resolve(Buffer.concat(chunks)));
    pdf.on("error", reject);
  });
}

function drawHeader(pdf: Pdf, title: string): void {
  pdf.font(BOLD_FONT).fontSize(16).fillColor(INK);
  pdf.text(printable(title), MARGIN, MARGIN, { width: CONTENT_WIDTH, lineBreak: false });
  pdf
    .moveTo(MARGIN, MARGIN + 23)
    .lineTo(PAGE.width - MARGIN, MARGIN + 23)
    .lineWidth(1.2)
    .strokeColor(INK)
    .stroke();
}

function drawFooters(pdf: Pdf, houseName: string, createdAt: Date): void {
  const { start, count } = pdf.bufferedPageRange();
  const date = createdAt.toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" });
  for (let index = 0; index < count; index += 1) {
    pdf.switchToPage(start + index);
    const y = PAGE.height - 46;
    pdf.font(FONT).fontSize(7.5).fillColor(MUTED);
    pdf.text(PDF_TEXTS.safety, MARGIN, y, { width: CONTENT_WIDTH, lineBreak: false });
    pdf.text(printable(PDF_TEXTS.footer(houseName, date)), MARGIN, y + 11, { lineBreak: false });
    pdf.text(PDF_TEXTS.page(index + 1, count), MARGIN, y + 11, {
      width: CONTENT_WIDTH,
      align: "right",
      lineBreak: false,
    });
  }
}

function drawCover(pdf: Pdf, places: Place[], pageOfRoom: ReadonlyMap<string, number>): void {
  // The list of rooms always fits; a house has far fewer rooms than lines on a page.
  const flow = new PageFlow(pdf, () => undefined);
  flow.paragraph(PDF_TEXTS.intro, { size: 10 });
  flow.y += 8;
  drawLegend(pdf, MARGIN, flow.y);
  flow.y += 130;
  flow.paragraph(PDF_TEXTS.contents, { size: 12, bold: true });
  flow.table(
    [
      { title: UI.details.room, width: 250 },
      { title: PDF_TEXTS.floor, width: 200 },
      { title: PDF_TEXTS.pageHeading, width: CONTENT_WIDTH - 450 },
    ],
    places.map(({ room, floor }) => [room.name, floor.name, String(pageOfRoom.get(room.id) ?? "")]),
  );
}

function drawLegend(pdf: Pdf, x: number, top: number): void {
  let y = top + 5;
  const label = (text: string): void => {
    pdf
      .font(FONT)
      .fontSize(8)
      .fillColor(INK)
      .text(text, x + 32, y - 4, { lineBreak: false });
    y += 14;
  };
  for (const system of ["power", "network", "smart_home"] as const) {
    pdf.moveTo(x, y).lineTo(x + 24, y);
    strokeCable(pdf, system, false);
    label(SYSTEM_NAMES[system]);
  }
  pdf.moveTo(x, y).lineTo(x + 24, y);
  strokeCable(pdf, "power", true);
  label(PDF_TEXTS.assumedRoute);
  for (const mounting of ["in_box", "under_plaster"] as const) {
    const socket = { type: "socket", mounting, system: "power" } as const;
    const data = { type: "data_socket", mounting, system: "network" } as const;
    drawSign(pdf, socket, signBox(socket, x + 7, y, 1));
    drawSign(pdf, data, signBox(data, x + 19, y, 1));
    label(UI.signNames[mounting]);
  }
  pdf.circle(x + 12, y, 2.2);
  strokeCable(pdf, "power", false);
  label(PDF_TEXTS.crossing);
}

function drawRoom(flow: PageFlow, house: House, { floor, room }: Place): void {
  const sheet = describeRoom(house, floor, room);
  drawRoomPlan(flow.pdf, house, sheet, { x: MARGIN, y: flow.y, ...PLAN });
  drawLegend(flow.pdf, MARGIN + PLAN.width + 30, flow.y + LEGEND_DROP);
  flow.y += PLAN.height + 10;

  if (sheet.otherItems.length > 0) {
    flow.paragraph(PDF_TEXTS.ceilingAndFloor, { size: 11, bold: true });
    flow.table(
      WALL_COLUMNS,
      sheet.otherItems.map((item) => describeItem(house, item)),
    );
    flow.y += 12;
  }
  const emptyWalls = sheet.walls.filter(isEmptyWall);
  for (const wall of sheet.walls) if (!isEmptyWall(wall)) drawWallBlock(flow, house, wall);
  drawEmptyWalls(
    flow,
    house,
    emptyWalls.filter(({ length }) => length >= MIN_WALL_CM),
  );
  const ids = [
    ...sheet.walls.flatMap(({ items }) => items.map(({ item }) => item)),
    ...sheet.otherItems,
  ]
    .map(({ id }) => id)
    .sort(compareIds);
  drawSupplyTable(flow, house, ids);
  drawRemarks(
    flow,
    house,
    sheet,
    emptyWalls.filter(({ length }) => length < MIN_WALL_CM),
  );
}

/** Leaves room for the letters around the plan. */
const LEGEND_DROP = 20;

function drawWallBlock(flow: PageFlow, house: House, wall: WallSheet): void {
  const headingHeight = 18;
  flow.ensure(headingHeight + wallDrawingSize(wall).height + 30);
  const size = `${round(wall.length)} x ${round(wall.height)} cm`;
  flow.paragraph(PDF_TEXTS.wall(wall.letter, size, wallScale(wall)), { size: 11, bold: true });
  drawWall(flow.pdf, house, wall, MARGIN, flow.y);
  flow.y += wallDrawingSize(wall).height;
  if (wall.items.length > 0) {
    const rows = wall.items
      .toSorted((a, b) => a.offset - b.offset || a.height - b.height)
      .map((wallItem) => describeItem(house, wallItem.item, wallItem));
    flow.table(WALL_COLUMNS, rows);
  }
  flow.y += 14;
}

/** Side by side, because there is nothing to read on them. */
function drawEmptyWalls(flow: PageFlow, house: House, walls: WallSheet[]): void {
  if (walls.length === 0) return;
  const rowHeight = Math.max(...walls.map((wall) => wallDrawingSize(wall).height)) + 14;
  flow.ensure(20 + rowHeight);
  flow.paragraph(PDF_TEXTS.emptyWalls, { size: 11, bold: true });
  let x = MARGIN;
  for (const wall of walls) {
    const width = Math.max(wallDrawingSize(wall).width, MIN_EMPTY_WALL_WIDTH);
    if (x > MARGIN && x + width > MARGIN + CONTENT_WIDTH) {
      x = MARGIN;
      flow.y += rowHeight;
      flow.ensure(rowHeight);
    }
    const title = PDF_TEXTS.emptyWall(wall.letter, round(wall.length), wallScale(wall));
    flow.pdf.font(FONT).fontSize(8).fillColor(INK).text(title, x, flow.y, { lineBreak: false });
    drawWall(flow.pdf, house, wall, x, flow.y + 12);
    x += width;
  }
  flow.y += rowHeight + 8;
}

function describeItem(house: House, item: RoomItem, place?: WallItem): string[] {
  const names = item.type === "panel" ? PANEL_MOUNTING_NAMES : MOUNTING_NAMES;
  const typeName = item.type === "panel" ? UI.details.panel : DEVICE_TYPE_NAMES[item.type];
  const about = item.location.certainty === "assumed" ? "ca. " : "";
  const position = "ceiling" in item.location ? UI.details.onCeiling : UI.details.onFloor;
  return [
    item.id,
    item.name ?? typeName,
    place ? `${about}${round(place.offset)} cm` : position,
    heightText(place, about),
    item.mounting ? names[item.mounting] : "",
    circuitText(house, item),
  ];
}

function heightText(place: WallItem | undefined, about: string): string {
  if (!place) return "";
  return place.isHeightKnown ? `${about}${round(place.height)} cm` : PDF_TEXTS.unknownHeight;
}

function circuitText(house: House, { id }: RoomItem): string {
  const devices = indexDevices(house.devices);
  const device = devices.get(id);
  const circuit = device && findCircuit(devices, device);
  if (!device || !circuit) return "";
  const text = [circuit.id, circuit.rating].filter(Boolean).join(", ");
  return isPowerAssumed(devices, device) ? `${text} (${PDF_TEXTS.assumed})` : text;
}

function drawRemarks(
  flow: PageFlow,
  house: House,
  { cablesWithoutRoute }: RoomSheet,
  hiddenWalls: WallSheet[],
): void {
  if (hiddenWalls.length > 0) {
    const names = hiddenWalls.map(({ letter, length }) => `${letter} (${round(length)} cm)`);
    flow.paragraph(PDF_TEXTS.hiddenWalls(names.join(", ")), { size: 8, color: MUTED });
  }
  if (cablesWithoutRoute.length === 0) return;
  flow.ensure(50);
  flow.paragraph(PDF_TEXTS.withoutRoute, { size: 11, bold: true });
  flow.paragraph(PDF_TEXTS.withoutRouteHint, { size: 8.5, color: MUTED });
  flow.table(
    [
      { title: PDF_TEXTS.columns.id, width: 90 },
      { title: UI.cable, width: CONTENT_WIDTH - 190 },
      { title: UI.details.cableType, width: 100 },
    ],
    cablesWithoutRoute
      .toSorted((a, b) => compareIds(a.id, b.id))
      .map((cable) => [cable.id, titleOf(house, cable.id) ?? "", cable.type ?? ""]),
  );
}

function round(length: number): string {
  return length.toLocaleString("de-DE", { maximumFractionDigits: 1, useGrouping: false });
}
