/** Frame around the wall, floor or piece of furniture that is being edited. */
import {
  BoxGeometry,
  BufferGeometry,
  EdgesGeometry,
  Float32BufferAttribute,
  LineBasicMaterial,
  LineSegments,
} from "three";
import { findWall, fromFirstCorner, wallHeight } from "../../house/geometry.ts";
import type { Floor, Furniture, PlanPoint, Room, RoomDesign } from "../../house/schema.ts";
import type { Selection } from "../design/selection.ts";
import { themeColor } from "./materials.ts";

/** Slightly larger than the piece, so that the lines do not flicker on its surface. */
const PIECE_MARGIN_CM = 2;

type Point3 = [number, number, number];

export function buildSelectionFrame(
  floor: Floor,
  room: Room,
  design: RoomDesign | undefined,
  selection: Selection,
): LineSegments | undefined {
  if (selection.kind === "piece") {
    const piece = design?.furniture[selection.index];
    return piece && framePiece(room, piece);
  }
  if (selection.surface === "floor" || selection.surface === "default") {
    const height = selection.surface === "floor" ? 1 : floor.height - 1;
    return frame(closedLine(room.corners.map(([x, y]): Point3 => [x, height, y])));
  }
  const wall = findWall(room, selection.surface);
  if (!wall) return undefined;
  const top = wallHeight(floor, room, wall.letter);
  const at = ([x, y]: PlanPoint, height: number): Point3 => [x, height, y];
  return frame(
    closedLine([at(wall.start, 0), at(wall.end, 0), at(wall.end, top), at(wall.start, top)]),
  );
}

function framePiece(room: Room, piece: Furniture): LineSegments {
  const [width, depth, height] = piece.size;
  const [x, y] = fromFirstCorner(room, piece.position);
  const box = new BoxGeometry(
    width + PIECE_MARGIN_CM,
    height + PIECE_MARGIN_CM,
    depth + PIECE_MARGIN_CM,
  );
  const lines = frame(new EdgesGeometry(box));
  box.dispose();
  lines.position.set(x, piece.lift + height / 2, y);
  lines.rotation.y = (-piece.rotation * Math.PI) / 180;
  return lines;
}

function closedLine(points: Point3[]): BufferGeometry {
  const segments = points.flatMap((point, index) => {
    const next = points[(index + 1) % points.length] ?? point;
    return [...point, ...next];
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(segments, 3));
  return geometry;
}

function frame(geometry: BufferGeometry): LineSegments {
  // Without depth test the frame stays visible behind furniture.
  const material = new LineBasicMaterial({ color: themeColor("--live"), depthTest: false });
  const lines = new LineSegments(geometry, material);
  lines.renderOrder = 1;
  return lines;
}
