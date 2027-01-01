/** What is planned on the two sides of a drywall: its finish and sockets. */
import type { DrywallSide, Finish, Furniture } from "./schema.ts";
import { typicalHeightOf } from "./typicalHeights.ts";

export type SideName = "front" | "back";
export type PlannedSocket = DrywallSide["sockets"][number];

export const SIDE_NAMES: SideName[] = ["front", "back"];
/** Distance between the middles of two sockets in one frame. */
const SOCKET_SPACING_CM = 7.1;

export function sideOf(piece: Furniture, name: SideName): DrywallSide {
  return piece[name] ?? { sockets: [] };
}

/** An empty side is left out, so that it does not end up in the file. */
export function withSide(piece: Furniture, name: SideName, side: DrywallSide): Furniture {
  const isEmpty = side.finish === undefined && side.sockets.length === 0;
  return { ...piece, [name]: isEmpty ? undefined : side };
}

/** The first socket is put in the middle, every further one into the same frame as the last. */
export function nextSocket(piece: Furniture, name: SideName): PlannedSocket {
  const width = piece.size[0];
  const last = sideOf(piece, name).sockets.at(-1);
  if (!last) return { offset: width / 2, height: typicalHeightOf("socket") };
  return { ...last, offset: Math.min(last.offset + SOCKET_SPACING_CM, width) };
}

/** False after the wall was made smaller than the place of the socket. */
export function isOnDrywall({ size }: Furniture, { offset, height }: PlannedSocket): boolean {
  return offset <= size[0] && height <= size[2];
}

/** Images and other finishes of both sides; empty for every other kind of furniture. */
export function finishesOf(piece: Furniture): Finish[] {
  return SIDE_NAMES.map((name) => piece[name]?.finish).filter((finish) => finish !== undefined);
}
