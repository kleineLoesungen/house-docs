/** Rough furniture made of boxes. Good enough to judge size and position. */
import {
  Box3,
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshLambertMaterial,
} from "three";
import { fromFirstCorner } from "../../house/geometry.ts";
import { roundToMillimetre } from "../../house/ownObjects.ts";
import type { Furniture, ObjectPart, Room } from "../../house/schema.ts";
import { buildDrywallSides } from "./drywall.ts";

const DEFAULT_COLOR = "#b9aa94";
const PLANT_COLOR = "#5d8a5b";
const LEG_CM = 5;
const STEP_HEIGHT_CM = 18;
const TREAD_THICKNESS_CM = 5;
const MIN_PART_CM = 0.1;

/** Box in fractions of the furniture size: x and z from -0.5 to 0.5, y from 0 to 1. */
interface Part {
  center: [number, number, number];
  size: [number, number, number];
  /** Brightness relative to the main color. */
  shade?: number;
}

const BOX: Part[] = [{ center: [0, 0.5, 0], size: [1, 1, 1] }];

const SOFA: Part[] = [
  { center: [0, 0.25, 0], size: [1, 0.5, 1] },
  { center: [0, 0.7, -0.38], size: [1, 0.6, 0.24], shade: 0.92 },
  { center: [-0.46, 0.38, 0], size: [0.08, 0.76, 1], shade: 0.86 },
  { center: [0.46, 0.38, 0], size: [0.08, 0.76, 1], shade: 0.86 },
];

const BED: Part[] = [
  { center: [0, 0.35, 0], size: [1, 0.7, 1], shade: 0.8 },
  { center: [0, 0.8, 0.02], size: [0.96, 0.25, 0.94] },
  { center: [0, 0.96, -0.36], size: [0.85, 0.16, 0.18], shade: 1.25 },
  { center: [0, 0.8, -0.49], size: [1, 1.6, 0.03], shade: 0.7 },
];

const CHAIR: Part[] = [
  { center: [0, 0.5, 0], size: [1, 0.06, 1] },
  { center: [0, 0.77, -0.46], size: [1, 0.46, 0.07] },
  ...[-0.45, 0.45].flatMap((x) =>
    [-0.45, 0.45].map(
      (z): Part => ({ center: [x, 0.24, z], size: [0.08, 0.48, 0.08], shade: 0.8 }),
    ),
  ),
];

const SHELF: Part[] = [
  { center: [-0.485, 0.5, 0], size: [0.03, 1, 1] },
  { center: [0.485, 0.5, 0], size: [0.03, 1, 1] },
  { center: [0, 0.5, -0.48], size: [1, 1, 0.03], shade: 0.8 },
  ...[0.01, 0.2, 0.4, 0.6, 0.8, 0.99].map(
    (y): Part => ({ center: [0, y, 0], size: [0.95, 0.015, 1] }),
  ),
];

/** The dark line suggests doors and shows where the front is. */
const CABINET: Part[] = [...BOX, { center: [0, 0.5, 0.5], size: [0.01, 0.94, 0.01], shade: 0.55 }];

const KITCHEN_UNIT: Part[] = [
  { center: [0, 0.48, -0.02], size: [1, 0.96, 0.96], shade: 0.95 },
  { center: [0, 0.98, 0], size: [1, 0.04, 1], shade: 1.05 },
];

const TV: Part[] = [{ center: [0, 0.5, 0], size: [1, 1, 1], shade: 0.15 }];

/** @param onLoad called when an image on a drywall has arrived and the scene must be drawn again */
export function buildFurniture(piece: Furniture, room: Room, onLoad: () => void): Group {
  const [x, y] = fromFirstCorner(room, piece.position);
  const group = new Group();
  for (const mesh of buildMeshes(piece)) group.add(mesh);
  for (const mesh of buildDrywallSides(piece, onLoad)) group.add(mesh);
  group.position.set(x, piece.lift, y);
  group.rotation.y = (-piece.rotation * Math.PI) / 180;
  return group;
}

function buildMeshes(piece: Furniture): Mesh[] {
  if (piece.type === "plant" || piece.type === "lamp") return buildRoundParts(piece);
  if (piece.parts) return piece.parts.map((part) => buildOwnPart(part, piece.size));
  return partsOf(piece).map((part) => buildPart(part, piece));
}

/** The parts a piece is drawn with, as a start for changing it into an own object. */
export function ownPartsOf(piece: Furniture): ObjectPart[] {
  const models = buildMeshes(piece).map((mesh) => {
    mesh.geometry.computeBoundingBox();
    const { min, max } = (mesh.geometry.boundingBox ?? new Box3()).clone().translate(mesh.position);
    const { color } = mesh.material as MeshLambertMaterial;
    const isRound = mesh.geometry instanceof CylinderGeometry;
    const part = { min, max, color: `#${color.getHexString()}`, isRound };
    mesh.geometry.dispose();
    (mesh.material as MeshLambertMaterial).dispose();
    return part;
  });
  // Some parts, such as the headboard of a bed, reach beyond the nominal size.
  const left = Math.min(...models.map(({ min }) => min.x));
  const back = Math.min(...models.map(({ min }) => min.z));
  return models.map(({ min, max, color, isRound }) => ({
    shape: isRound ? "cylinder" : "box",
    position: roundAll([min.x - left, min.z - back, Math.max(min.y, 0)]),
    size: roundAll([max.x - min.x, max.z - min.z, max.y - min.y], MIN_PART_CM),
    color,
  }));
}

function roundAll([x, y, z]: [number, number, number], minimum = 0): [number, number, number] {
  const round = (value: number): number => Math.max(minimum, roundToMillimetre(value));
  return [round(x), round(y), round(z)];
}

function buildOwnPart(
  { shape, position, size, color }: ObjectPart,
  [objectWidth, objectDepth]: Furniture["size"],
): Mesh {
  const [width, depth, height] = size;
  const geometry =
    shape === "box" ? new BoxGeometry(1, 1, 1) : new CylinderGeometry(0.5, 0.5, 1, 32);
  geometry.scale(width, height, depth);
  const mesh = new Mesh(geometry, new MeshLambertMaterial({ color }));
  mesh.position.set(
    position[0] + width / 2 - objectWidth / 2,
    position[2] + height / 2,
    position[1] + depth / 2 - objectDepth / 2,
  );
  return mesh;
}

function partsOf(piece: Furniture): Part[] {
  switch (piece.type) {
    case "sofa":
      return SOFA;
    case "bed":
      return BED;
    case "chair":
      return CHAIR;
    case "shelf":
      return SHELF;
    case "cabinet":
    case "wall_cabinet":
      return CABINET;
    case "kitchen_unit":
      return KITCHEN_UNIT;
    case "tv":
      return TV;
    case "table":
      return tableParts(piece);
    case "stairs":
      return stairParts(piece);
    case "open_stairs":
      return openStairParts(piece);
    case "plant":
    case "lamp":
    case "custom":
      return [];
    case "box":
    case "wall_board":
    case "drywall":
    case "rug":
      return BOX;
  }
}

function tableParts({ size: [width, depth, height] }: Furniture): Part[] {
  const legWidth = LEG_CM / width;
  const legDepth = LEG_CM / depth;
  const topHeight = 4 / height;
  const x = 0.5 - legWidth;
  const z = 0.5 - legDepth;
  const legs = [-x, x].flatMap((legX) =>
    [-z, z].map(
      (legZ): Part => ({
        center: [legX, (1 - topHeight) / 2, legZ],
        size: [legWidth, 1 - topHeight, legDepth],
        shade: 0.8,
      }),
    ),
  );
  return [{ center: [0, 1 - topHeight / 2, 0], size: [1, topHeight, 1] }, ...legs];
}

/** Steps rise from the front to the back. */
function stairParts({ size: [, , height] }: Furniture): Part[] {
  const count = Math.max(1, Math.round(height / STEP_HEIGHT_CM));
  return Array.from({ length: count }, (_, index) => ({
    center: [0, (index + 1) / count / 2, 0.5 - (index + 0.5) / count],
    size: [1, (index + 1) / count, 1 / count],
    shade: index % 2 === 0 ? 1 : 0.9,
  }));
}

/** Only the treads, so that the space below stays visible. */
function openStairParts(piece: Furniture): Part[] {
  const thickness = TREAD_THICKNESS_CM / piece.size[2];
  return stairParts(piece).map(({ center: [x, , z], size: [width, top, depth], shade }) => ({
    center: [x, top - thickness / 2, z],
    size: [width, thickness, depth],
    shade,
  }));
}

function buildPart(part: Part, piece: Furniture): Mesh {
  const [width, depth, height] = piece.size;
  const [sizeX, sizeY, sizeZ] = part.size;
  const [x, y, z] = part.center;
  const mesh = new Mesh(
    new BoxGeometry(sizeX * width, sizeY * height, sizeZ * depth),
    new MeshLambertMaterial({ color: shaded(piece.color ?? DEFAULT_COLOR, part.shade ?? 1) }),
  );
  mesh.position.set(x * width, y * height, z * depth);
  return mesh;
}

/** Plants and lamps: a foot and a wider upper part. */
function buildRoundParts(piece: Furniture): Mesh[] {
  const [width, , height] = piece.size;
  const isPlant = piece.type === "plant";
  const footHeight = height * (isPlant ? 0.3 : 0.75);
  const footRadius = isPlant ? width * 0.32 : 2;
  const foot = new Mesh(
    new CylinderGeometry(footRadius, footRadius * 0.8, footHeight, 20),
    new MeshLambertMaterial({ color: piece.color ?? DEFAULT_COLOR }),
  );
  foot.position.y = footHeight / 2;
  const upper = new Mesh(
    new CylinderGeometry(width * 0.3, width * 0.5, height - footHeight, isPlant ? 9 : 24),
    new MeshLambertMaterial({ color: isPlant ? PLANT_COLOR : "#f4e6c3" }),
  );
  upper.position.y = footHeight + (height - footHeight) / 2;
  return [foot, upper];
}

function shaded(color: string, factor: number): Color {
  return new Color(color).multiplyScalar(factor);
}
