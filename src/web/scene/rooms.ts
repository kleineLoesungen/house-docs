/**
 * Walls, floors, windows and doors of one storey.
 *
 * Wall surfaces are visible only from inside their room. Seen from outside, the near walls
 * therefore disappear and the view opens like a doll's house.
 */
import {
  BackSide,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  FrontSide,
  Group,
  Mesh,
  MeshLambertMaterial,
  Path,
  Shape,
  ShapeGeometry,
} from "three";
import {
  cutHoles,
  holesInWall,
  lowWallOutline,
  outlineAtCeiling,
  type Rect,
  type ResolvedOpening,
  resolveOpening,
  type Wall,
  wallBehindLowWall,
  wallHeight,
  wallsOf,
} from "../../house/geometry.ts";
import type { Finish, Floor, PlanPoint, Room, RoomDesign } from "../../house/schema.ts";
import { finishMaterial } from "./materials.ts";

const DEFAULT_WALL: Finish = { type: "paint", color: "#f2f1ec" };
const DEFAULT_FLOOR: Finish = { type: "paint", color: "#c8c2b6" };
const WALL_CUT_COLOR = "#66757a";
const CEILING_COLOR = "#ffffff";
const REVEAL_COLOR = "#dcdcd6";
const GLASS_COLOR = "#a9d3e6";

export interface StoreyModel {
  group: Group;
  /** Used to find out whether a clicked device is hidden behind a wall. */
  walls: Mesh[];
  /** Floor surfaces with the id of their room, used to walk to a clicked spot. */
  floors: Map<Mesh, string>;
}

export function buildStorey(floor: Floor, designs: RoomDesign[], onLoad: () => void): StoreyModel {
  const group = new Group();
  const walls: Mesh[] = [];
  const floors = new Map<Mesh, string>();
  const openings = floor.openings
    .map((opening) => resolveOpening(floor, opening))
    .filter((opening) => opening !== undefined);

  for (const room of floor.rooms) {
    const design = designs.find((candidate) => candidate.room === room.id);
    floors.set(buildFloorSurface(room, design?.floor ?? DEFAULT_FLOOR, onLoad), room.id);
    group.add(buildCeiling(room, floor.height));
    for (const wall of wallsOf(room.corners)) {
      const finish = finishOf(design, wall.letter);
      const parts = cutHoles(
        wall.length,
        wallHeight(floor, room, wall.letter),
        holesInWall(openings, room.id, wall.letter),
      );
      const material = finishMaterial(finish, FrontSide, onLoad);
      walls.push(new Mesh(wallGeometry(wall, parts), material));
    }
    walls.push(...buildSurfacesAboveLowWalls(floor, room, design, onLoad));
  }
  group.add(...floors.keys(), ...walls, ...buildWallTops(floor), ...openings.map(buildOpening));
  return { group, walls, floors };
}

function finishOf(design: RoomDesign | undefined, letter: string): Finish {
  return design?.walls[letter] ?? design?.walls.default ?? DEFAULT_WALL;
}

/** Without these, the full wall would have a gap between each low wall and the ceiling. */
function buildSurfacesAboveLowWalls(
  floor: Floor,
  room: Room,
  design: RoomDesign | undefined,
  onLoad: () => void,
): Mesh[] {
  return room.low_walls.flatMap((lowWall) => {
    const wall = wallBehindLowWall(room, lowWall);
    if (!wall) return [];
    const { height } = lowWall;
    const part = { x: 0, y: height, width: wall.length, height: floor.height - height };
    const material = finishMaterial(finishOf(design, wall.letter), FrontSide, onLoad);
    return [new Mesh(wallGeometry(wall, [part]), material)];
  });
}

function buildFloorSurface(room: Room, finish: Finish, onLoad: () => void): Mesh {
  const surface = new Mesh(
    new ShapeGeometry(shapeOf(room.corners)),
    finishMaterial(finish, BackSide, onLoad),
  );
  // Turns plan coordinates (x, y) into the horizontal plane (x, z).
  surface.rotation.x = Math.PI / 2;
  return surface;
}

/** Visible only from below, so it does not cover the room in the views from above. */
function buildCeiling(room: Room, height: number): Mesh {
  const material = new MeshLambertMaterial({ color: CEILING_COLOR, side: FrontSide });
  const ceiling = new Mesh(new ShapeGeometry(shapeOf(outlineAtCeiling(room))), material);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = height;
  return ceiling;
}

/** The wall thickness, seen from above: house outline minus rooms, plus the lower tops of low walls. */
function buildWallTops(floor: Floor): Mesh[] {
  const fullWalls = shapeOf(floor.outline);
  fullWalls.holes.push(
    ...floor.rooms.map((room) => new Path(shapeOf(outlineAtCeiling(room)).getPoints())),
  );
  const lowWallTops = floor.rooms.flatMap((room) =>
    room.low_walls.map((lowWall) =>
      buildWallTop(shapeOf(lowWallOutline(room, lowWall)), lowWall.height),
    ),
  );
  return [buildWallTop(fullWalls, floor.height), ...lowWallTops];
}

function buildWallTop(shape: Shape, height: number): Mesh {
  // Both sides, because the outline of a low wall runs in the opposite direction.
  const material = new MeshLambertMaterial({ color: WALL_CUT_COLOR, side: DoubleSide });
  const top = new Mesh(new ShapeGeometry(shape), material);
  top.rotation.x = Math.PI / 2;
  top.position.y = height;
  return top;
}

function shapeOf(corners: PlanPoint[]): Shape {
  const shape = new Shape();
  corners.forEach(([x, y], index) => {
    if (index === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();
  return shape;
}

/** One quad per part. Texture coordinates start at the lower left corner of the wall. */
function wallGeometry(wall: Wall, parts: Rect[]): BufferGeometry {
  const quads = parts.map((part): Quad => {
    const right = part.x + part.width;
    const top = part.y + part.height;
    return [
      [part.x, part.y],
      [right, part.y],
      [right, top],
      [part.x, top],
    ];
  });
  const at = ([along, height]: PlanPoint): Point3 => [
    wall.start[0] + wall.direction[0] * along,
    height,
    wall.start[1] + wall.direction[1] * along,
  ];
  return quadGeometry(
    quads.map((quad) => quad.map(at) as Quad3),
    quads.flat(),
  );
}

/** Lining of an opening through the thickness of the wall, plus the glass of a window. */
function buildOpening({ opening, near, far }: ResolvedOpening): Group {
  const bottom = opening.sill;
  const top = opening.sill + opening.height;
  const [nearStart, nearEnd] = near;
  const [farStart, farEnd] = far;
  const at = ([x, z]: PlanPoint, y: number): Point3 => [x, y, z];
  const horizontal = (y: number): Quad3 => [
    at(nearStart, y),
    at(nearEnd, y),
    at(farEnd, y),
    at(farStart, y),
  ];
  const upright = (a: PlanPoint, b: PlanPoint): Quad3 => [
    at(a, bottom),
    at(b, bottom),
    at(b, top),
    at(a, top),
  ];

  const lining = [
    horizontal(bottom),
    horizontal(top),
    upright(nearStart, farStart),
    upright(nearEnd, farEnd),
  ];
  const group = new Group();
  group.add(
    new Mesh(
      quadGeometry(lining),
      new MeshLambertMaterial({ color: REVEAL_COLOR, side: DoubleSide }),
    ),
  );
  if (opening.type === "window") {
    const glass = upright(middleOf(nearStart, farStart), middleOf(nearEnd, farEnd));
    const material = new MeshLambertMaterial({
      color: GLASS_COLOR,
      transparent: true,
      opacity: 0.45,
      side: DoubleSide,
    });
    group.add(new Mesh(quadGeometry([glass]), material));
  }
  return group;
}

function middleOf(a: PlanPoint, b: PlanPoint): PlanPoint {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

type Point3 = [number, number, number];
type Quad = [PlanPoint, PlanPoint, PlanPoint, PlanPoint];
type Quad3 = [Point3, Point3, Point3, Point3];

/** Builds two triangles per quad from its corners 0-1-2 and 0-2-3. */
function quadGeometry(quads: Quad3[], textureCoordinates: PlanPoint[] = []): BufferGeometry {
  const geometry = new BufferGeometry();
  const indices = quads.flatMap((_quad, index) => {
    const first = index * 4;
    return [first, first + 1, first + 2, first, first + 2, first + 3];
  });
  geometry.setAttribute("position", new Float32BufferAttribute(quads.flat(2), 3));
  if (textureCoordinates.length > 0) {
    geometry.setAttribute("uv", new Float32BufferAttribute(textureCoordinates.flat(), 2));
  }
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
