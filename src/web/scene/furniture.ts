/** Rough furniture made of boxes. Good enough to judge size and position. */
import { BoxGeometry, Color, CylinderGeometry, Group, Mesh, MeshLambertMaterial } from "three";
import { fromFirstCorner } from "../../house/geometry.ts";
import type { Furniture, Room } from "../../house/schema.ts";

const DEFAULT_COLOR = "#b9aa94";
const PLANT_COLOR = "#5d8a5b";
const LEG_CM = 5;
const STEP_HEIGHT_CM = 18;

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

const TV: Part[] = [{ center: [0, 0.5, 0], size: [1, 1, 1], shade: 0.15 }];

export function buildFurniture(piece: Furniture, room: Room): Group {
  const [x, y] = fromFirstCorner(room, piece.position);
  const group = new Group();
  const isRound = piece.type === "plant" || piece.type === "lamp";
  const meshes = isRound
    ? buildRoundParts(piece)
    : partsOf(piece).map((part) => buildPart(part, piece));
  group.add(...meshes);
  group.position.set(x, piece.lift, y);
  group.rotation.y = (-piece.rotation * Math.PI) / 180;
  return group;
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
      return CABINET;
    case "tv":
      return TV;
    case "table":
      return tableParts(piece);
    case "stairs":
      return stairParts(piece);
    case "plant":
    case "lamp":
      return [];
    case "box":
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
