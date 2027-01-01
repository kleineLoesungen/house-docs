/** Tints the floor of the chosen room, so that it can be found from above. */
import { Mesh, MeshBasicMaterial, Shape, ShapeGeometry, Vector2 } from "three";
import type { Room } from "../../house/schema.ts";

const COLOR = "#8d5fa3";
const OPACITY = 0.38;
/** Above rugs, below furniture. */
const HEIGHT_CM = 3;

export function buildRoomMark(room: Room): Mesh {
  const shape = new Shape(room.corners.map(([x, y]) => new Vector2(x, -y)));
  const material = new MeshBasicMaterial({ color: COLOR, transparent: true, opacity: OPACITY });
  const mark = new Mesh(new ShapeGeometry(shape), material);
  // Shapes are drawn upright; lying down, their y axis points away from the viewer.
  mark.rotation.x = -Math.PI / 2;
  mark.position.y = HEIGHT_CM;
  return mark;
}
