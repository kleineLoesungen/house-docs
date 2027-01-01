/** Finish and planned sockets on the two sides of a drywall. */
import { BoxGeometry, FrontSide, Mesh, MeshLambertMaterial, PlaneGeometry } from "three";
import { isOnDrywall, SIDE_NAMES, type SideName } from "../../house/drywall.ts";
import type { Finish, Furniture } from "../../house/schema.ts";
import { SOCKET_SIZE_CM } from "./electrical.ts";
import { finishMaterial } from "./materials.ts";

/** Keeps the finish in front of the wall itself without a visible gap. */
const GAP_CM = 0.2;
const SOCKET_DEPTH_CM = 2;
/** Paler than installed sockets, because these are only planned. */
const PLANNED_SOCKET_COLOR = "#86b6e6";

/** @param onLoad called when an image has arrived and the scene must be drawn again */
export function buildDrywallSides(piece: Furniture, onLoad: () => void): Mesh[] {
  return SIDE_NAMES.flatMap((name) => {
    const side = piece[name];
    if (!side) return [];
    const sockets = side.sockets
      .filter((socket) => isOnDrywall(piece, socket))
      .map(({ offset, height }) => {
        const geometry = new BoxGeometry(SOCKET_SIZE_CM, SOCKET_SIZE_CM, SOCKET_DEPTH_CM);
        const mesh = new Mesh(geometry, new MeshLambertMaterial({ color: PLANNED_SOCKET_COLOR }));
        return placeOnSide(mesh, piece, name, [offset, height]);
      });
    return side.finish ? [buildFinish(piece, name, side.finish, onLoad), ...sockets] : sockets;
  });
}

function buildFinish(piece: Furniture, name: SideName, finish: Finish, onLoad: () => void): Mesh {
  const [width, , height] = piece.size;
  const geometry = new PlaneGeometry(width, height);
  // Materials expect centimetres from the lower left corner instead of fractions.
  const { uv } = geometry.attributes;
  for (let index = 0; uv && index < uv.count; index++) {
    uv.setXY(index, uv.getX(index) * width, uv.getY(index) * height);
  }
  const mesh = new Mesh(geometry, finishMaterial(finish, FrontSide, onLoad));
  return placeOnSide(mesh, piece, name, [width / 2, height / 2]);
}

/** @param spot from the left edge, as seen from that side, and from the floor */
function placeOnSide(
  mesh: Mesh,
  { size: [width, depth] }: Furniture,
  name: SideName,
  [fromLeft, height]: [number, number],
): Mesh {
  const direction = name === "front" ? 1 : -1;
  mesh.position.set(direction * (fromLeft - width / 2), height, direction * (depth / 2 + GAP_CM));
  // Turned around, the left edge of the back is where the right edge of the front is.
  mesh.rotation.y = name === "front" ? 0 : Math.PI;
  return mesh;
}
