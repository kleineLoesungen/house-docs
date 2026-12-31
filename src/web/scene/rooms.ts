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
  openingsInWall,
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
import { disposeMaterial, finishMaterial } from "./materials.ts";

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
  /** All walls and floors that can have a finish. */
  surfaces: Map<Mesh, Surface>;
  /** The surfaces and invisible panes that make a click on a window hit its wall. */
  clickable: Map<Mesh, Surface>;
}

export interface Surface {
  roomId: string;
  /** "floor" or the letter of the wall */
  surface: string;
}

/** Gives the walls and the floor of one room new materials. */
export function applyDesign(
  surfaces: ReadonlyMap<Mesh, Surface>,
  design: RoomDesign,
  onLoad: () => void,
): void {
  for (const [mesh, { roomId, surface }] of surfaces) {
    if (roomId !== design.room) continue;
    disposeMaterial(mesh);
    mesh.material = surfaceMaterial(design, surface, onLoad);
  }
}

function surfaceMaterial(
  design: RoomDesign | undefined,
  surface: string,
  onLoad: () => void,
): MeshLambertMaterial {
  if (surface === "floor") return finishMaterial(design?.floor ?? DEFAULT_FLOOR, BackSide, onLoad);
  return finishMaterial(finishOf(design, surface), FrontSide, onLoad);
}

export function buildStorey(floor: Floor, designs: RoomDesign[], onLoad: () => void): StoreyModel {
  const group = new Group();
  const walls: Mesh[] = [];
  const floors = new Map<Mesh, string>();
  const surfaces = new Map<Mesh, Surface>();
  const panes = new Map<Mesh, Surface>();
  const openings = floor.openings
    .map((opening) => resolveOpening(floor, opening))
    .filter((opening) => opening !== undefined);

  for (const room of floor.rooms) {
    const design = designs.find((candidate) => candidate.room === room.id);
    const addWall = (wall: Wall, parts: Rect[]): void => {
      const material = surfaceMaterial(design, wall.letter, onLoad);
      const mesh = new Mesh(wallGeometry(wall, parts), material);
      walls.push(mesh);
      surfaces.set(mesh, { roomId: room.id, surface: wall.letter });
    };
    const floorSurface = buildFloorSurface(room, surfaceMaterial(design, "floor", onLoad));
    floors.set(floorSurface, room.id);
    surfaces.set(floorSurface, { roomId: room.id, surface: "floor" });
    group.add(buildCeiling(room, floor.height));
    for (const wall of wallsOf(room.corners)) {
      const parts = cutHoles(
        wall.length,
        wallHeight(floor, room, wall.letter),
        holesInWall(openings, room.id, wall.letter),
      );
      addWall(wall, parts);
      // Doors stay open, so that a click through them still leads into the next room.
      const windows = openingsInWall(openings, room.id, wall.letter).filter(
        ({ type }) => type === "window",
      );
      const pane = new Mesh(wallGeometry(wall, windows), new MeshLambertMaterial());
      pane.visible = false;
      panes.set(pane, { roomId: room.id, surface: wall.letter });
    }
    for (const { wall, part } of surfacesAboveLowWalls(floor, room)) addWall(wall, [part]);
  }
  group.add(
    ...floors.keys(),
    ...walls,
    ...panes.keys(),
    ...buildWallTops(floor),
    ...openings.map(buildOpening),
  );
  const clickable = new Map([...surfaces, ...panes]);
  return { group, walls, floors, surfaces, clickable };
}

function finishOf(design: RoomDesign | undefined, letter: string): Finish {
  return design?.walls[letter] ?? design?.walls.default ?? DEFAULT_WALL;
}

/** Without these, the full wall would have a gap between each low wall and the ceiling. */
function surfacesAboveLowWalls(floor: Floor, room: Room): { wall: Wall; part: Rect }[] {
  return room.low_walls.flatMap((lowWall) => {
    const wall = wallBehindLowWall(room, lowWall);
    if (!wall) return [];
    const { height } = lowWall;
    const part = { x: 0, y: height, width: wall.length, height: floor.height - height };
    return [{ wall, part }];
  });
}

function buildFloorSurface(room: Room, material: MeshLambertMaterial): Mesh {
  const surface = new Mesh(new ShapeGeometry(shapeOf(room.corners)), material);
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
