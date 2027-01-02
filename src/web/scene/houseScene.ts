/** The interactive 3D view. Shows one storey at a time and draws only when something changed. */
import {
  DirectionalLight,
  Group,
  HemisphereLight,
  LineSegments,
  Mesh,
  type Object3D,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { type Dependencies, NO_DEPENDENCIES } from "../../house/dependencies.ts";
import { isInside } from "../../house/geometry.ts";
import type { House } from "../../house/house.ts";
import type { Measurement } from "../../house/measure.ts";
import { indexDevices } from "../../house/power.ts";
import type { ItemSpot } from "../../house/roomItems.ts";
import type { Floor, PlanPoint, Room, RoomDesign } from "../../house/schema.ts";
import { systemOfCable } from "../../house/system.ts";
import { findStandpoint, findStandpointFacing, spotAhead } from "../../house/walking.ts";
import type { Selection } from "../design/selection.ts";
import { Arranger, type ArrangerEvents, type Picked, type PickedPiece } from "./arranger.ts";
import { buildDependencyOverlay, disposeDependencyOverlay } from "./dependencyOverlay.ts";
import { buildDimensionLines, disposeDimensionLines } from "./dimensionLines.ts";
import {
  buildCableMarker,
  buildDeviceMarker,
  buildPanelMarker,
  type Marker,
} from "./electrical.ts";
import { buildFurniture } from "./furniture.ts";
import { disposeMaterial, themeColor } from "./materials.ts";
import { bestAimed, narrowlyMissed } from "./picking.ts";
import { buildRoomMark } from "./roomMark.ts";
import { applyDesign, buildStorey, type Surface } from "./rooms.ts";
import { buildSelectionFrame } from "./selectionFrame.ts";
import { WalkControls } from "./walkControls.ts";

export type Layer = "furniture" | "devices" | "cables";
export type Angle = "top" | "free";

export interface SceneEvents extends ArrangerEvents {
  /** A device or cable was clicked, or nothing while something was selected. */
  onSelect(id: string | undefined): void;
  /** The floor of a room was clicked from above. */
  onPickRoom(roomId: string, isDoubleClick: boolean): void;
  /** The visitor has walked into a room. */
  onEnterRoom(roomId: string): void;
  /** Furniture or a wall was clicked to see its dimensions, or nothing. */
  onMeasure(picked: Picked | undefined): void;
}

const METRES_PER_CM = 0.01;
const FIELD_OF_VIEW_DEGREES = 45;
/** Wider inside a room, where walls are close. */
const WALKING_FIELD_OF_VIEW_DEGREES = 70;
/** Pointer movement above this counts as turning the view, not as a click. */
const CLICK_TOLERANCE_PIXELS = 6;
const DOUBLE_CLICK_MS = 450;
/** How far a click may miss a device, seen from above. */
const MISSED_BY_PIXELS = 14;
/** Markers sit in the wall surface, so a wall slightly in front does not hide them. */
const HIDDEN_BEHIND_WALL_M = 0.3;
/** Almost vertical; exactly vertical would leave the turning direction undefined. */
const TOP_VIEW_DIRECTION = new Vector3(0, 1, 0.001).normalize();
/** Below the middle of the picture, in the range from -1 to 1. */
const NEW_PIECE_AIM = new Vector2(0, -0.3);
const FREE_VIEW_DIRECTION = new Vector3(0.35, 1, 0.75).normalize();

interface StoreyContent {
  root: Group;
  walls: Mesh[];
  floors: Map<Mesh, string>;
  surfaces: Map<Mesh, Surface>;
  clickable: Map<Mesh, Surface>;
  layers: Record<Layer, Group>;
  /** Furniture per room, so that one room can be furnished again without the others. */
  furniture: Map<string, Group>;
  markers: Marker[];
}

export class HouseScene {
  readonly #host: HTMLElement;
  readonly #house: House;
  readonly #renderer: WebGLRenderer;
  readonly #scene = new Scene();
  readonly #camera = new PerspectiveCamera(FIELD_OF_VIEW_DEGREES, 1, 0.05, 200);
  readonly #controls: OrbitControls;
  readonly #walk: WalkControls;
  readonly #events: SceneEvents;
  readonly #arranger: Arranger;
  readonly #designs: Map<string, RoomDesign>;
  readonly #pieces = new Map<Object3D, PickedPiece>();
  #selectionFrame?: Object3D;
  #dimensionLines?: Group;
  readonly #hiddenLayers = new Set<Layer>();
  #content?: StoreyContent;
  #floor?: Floor;
  #dependencies: Dependencies = NO_DEPENDENCIES;
  #overlay?: Group;
  #roomMark?: Object3D;
  #isFrameRequested = false;
  #visitedRoomId?: string;
  #framed?: { corners: PlanPoint[]; angle: Angle };
  #hasSize = false;
  #lastFloorClick?: { roomId: string; time: number };

  /** @throws if the browser has no WebGL */
  constructor(host: HTMLElement, house: House, events: SceneEvents) {
    this.#host = host;
    this.#events = events;
    this.#house = house;
    this.#designs = new Map(house.designs.map((design) => [design.room, design]));
    this.#renderer = new WebGLRenderer({ antialias: true });
    this.#renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    host.prepend(this.#renderer.domElement);

    // Bright, even light, so that wall colors look close to the color code in the file.
    const sun = new DirectionalLight("#ffffff", 0.9);
    sun.position.set(4, 10, 6);
    this.#scene.add(new HemisphereLight("#ffffff", "#e8e5de", 2.7), sun);

    this.#controls = new OrbitControls(this.#camera, this.#renderer.domElement);
    this.#controls.maxPolarAngle = Math.PI * 0.55;
    this.#controls.addEventListener("change", () => this.#requestFrame());

    this.#walk = new WalkControls(this.#camera, this.#renderer.domElement, () =>
      this.#requestFrame(),
    );
    this.#arranger = new Arranger(
      host,
      {
        camera: this.#camera,
        aimAt: (event) => this.#aimAt(event),
        pieces: () => (this.#content?.layers.furniture.visible ? this.#pieces : new Map()),
        surfaces: () => this.#content?.clickable ?? new Map(),
      },
      events,
    );
    this.#listenForClicks();
    this.#followTheme();
    new ResizeObserver(() => this.#resize()).observe(host);
  }

  showFloor(floor: Floor): void {
    if (this.#floor === floor) return;
    if (this.#content) {
      this.#scene.remove(this.#content.root);
      disposeAll(this.#content.root);
    }
    this.#floor = floor;
    this.#content = this.#buildContent(floor);
    this.#scene.add(this.#content.root);
    this.#applyLayers();
    this.#applyHighlights();
  }

  /** While arranging, clicks select walls, floors and furniture instead of devices. */
  setArranging(isArranging: boolean): void {
    this.#arranger.isActive = isArranging;
  }

  showDesign(design: RoomDesign): void {
    const previous = this.#designs.get(design.room);
    this.#designs.set(design.room, design);
    if (!this.#content) return;
    const isRepainted = previous?.floor !== design.floor || previous?.walls !== design.walls;
    if (isRepainted) {
      applyDesign(this.#content.surfaces, design, () => this.#requestFrame());
    }
    const room = this.#floor?.rooms.find((candidate) => candidate.id === design.room);
    if (room) this.#furnish(this.#content, room);
    this.#requestFrame();
  }

  /** Draws a frame around what is being edited. */
  showSelection(room: Room | undefined, selection: Selection | undefined): void {
    if (this.#selectionFrame) {
      this.#selectionFrame.removeFromParent();
      disposeAll(this.#selectionFrame);
    }
    const design = room && this.#designs.get(room.id);
    this.#selectionFrame =
      room && selection && this.#floor
        ? buildSelectionFrame(this.#floor, room, design, selection)
        : undefined;
    if (this.#selectionFrame) this.#content?.root.add(this.#selectionFrame);
    this.#requestFrame();
  }

  showMeasurement(measurement: Measurement | undefined): void {
    if (this.#dimensionLines) {
      this.#dimensionLines.removeFromParent();
      disposeDimensionLines(this.#dimensionLines);
    }
    this.#dimensionLines = measurement && buildDimensionLines(measurement);
    if (this.#dimensionLines) this.#scene.add(this.#dimensionLines);
    this.#requestFrame();
  }

  /** A spot in the room that the user is looking at. */
  spotInView(room: Room): PlanPoint | undefined {
    if (this.#walk.isActive) return spotAhead(room, this.#walk.standpoint);
    const raycaster = new Raycaster();
    raycaster.setFromCamera(NEW_PIECE_AIM, this.#camera);
    const spot = this.#floorSpotAt(raycaster);
    return spot?.roomId === room.id ? spot.position : undefined;
  }

  setLayerVisible(layer: Layer, isVisible: boolean): void {
    if (isVisible) this.#hiddenLayers.delete(layer);
    else this.#hiddenLayers.add(layer);
    this.#applyLayers();
  }

  showDependencies(dependencies: Dependencies): void {
    this.#dependencies = dependencies;
    this.#applyHighlights();
  }

  /** Shows from above which room is chosen. */
  markRoom(room: Room | undefined): void {
    if (this.#roomMark) {
      this.#roomMark.removeFromParent();
      disposeAll(this.#roomMark);
    }
    this.#roomMark = room && !this.#walk.isActive ? buildRoomMark(room) : undefined;
    if (this.#roomMark) this.#content?.root.add(this.#roomMark);
    this.#requestFrame();
  }

  /**
   * Puts the visitor into a room, at eye level. Without something to face, nothing happens if they
   * are already there.
   */
  enterRoom(room: Room, facing?: ItemSpot): void {
    const isAlreadyThere = this.#walk.isActive && this.#visitedRoomId === room.id;
    if (!this.#floor || (isAlreadyThere && !facing)) return;
    const furniture = this.#designs.get(room.id)?.furniture ?? [];
    this.#visitedRoomId = room.id;
    this.#controls.enabled = false;
    this.#setFieldOfView(WALKING_FIELD_OF_VIEW_DEGREES);
    const standpoint = facing
      ? findStandpointFacing(room, furniture, facing)
      : findStandpoint(room, furniture);
    this.#walk.start(this.#floor, standpoint);
    this.#showOverlay();
  }

  /** Moves the camera above the house so that the area fills the view. */
  frame(corners: PlanPoint[], angle: Angle): void {
    this.#walk.stop();
    this.#showOverlay();
    this.#controls.enabled = true;
    this.#setFieldOfView(FIELD_OF_VIEW_DEGREES);
    this.#framed = { corners, angle };
    const xs = corners.map(([x]) => x * METRES_PER_CM);
    const zs = corners.map(([, y]) => y * METRES_PER_CM);
    const width = Math.max(...xs) - Math.min(...xs);
    const depth = Math.max(...zs) - Math.min(...zs);
    const target = new Vector3(Math.min(...xs) + width / 2, 1, Math.min(...zs) + depth / 2);

    const halfAngle = (FIELD_OF_VIEW_DEGREES * Math.PI) / 360;
    const visibleHeight = Math.max(depth, width / this.#camera.aspect);
    const margin = angle === "top" ? 1.15 : 1.4;
    const distance = (visibleHeight * margin) / 2 / Math.tan(halfAngle) + 1;
    const direction = angle === "top" ? TOP_VIEW_DIRECTION : FREE_VIEW_DIRECTION;
    this.#controls.target.copy(target);
    this.#camera.position.copy(target).addScaledVector(direction, distance);
    this.#controls.update();
    this.#requestFrame();
  }

  #buildContent(floor: Floor): StoreyContent {
    const redraw = () => this.#requestFrame();
    const storey = buildStorey(floor, [...this.#designs.values()], redraw);
    const layers = { furniture: new Group(), devices: new Group(), cables: new Group() };

    const deviceMarkers = this.#buildDeviceMarkers(floor);
    const devices = indexDevices(this.#house.devices);
    const cableMarkers = this.#house.cables
      .filter((cable) => cable.route?.floor === floor.id)
      .map((cable) => buildCableMarker(cable, systemOfCable(devices, cable)))
      .filter((marker) => marker !== undefined);
    addAll(
      layers.devices,
      deviceMarkers.map((marker) => marker.group),
    );
    addAll(
      layers.cables,
      cableMarkers.map((marker) => marker.group),
    );

    const root = new Group();
    root.scale.setScalar(METRES_PER_CM);
    root.add(storey.group, ...Object.values(layers));
    const content: StoreyContent = {
      root,
      walls: storey.walls,
      floors: storey.floors,
      surfaces: storey.surfaces,
      clickable: storey.clickable,
      layers,
      furniture: new Map(),
      markers: [...deviceMarkers, ...cableMarkers],
    };
    this.#pieces.clear();
    for (const room of floor.rooms) this.#furnish(content, room);
    return content;
  }

  /** Replaces all furniture of a room. */
  #furnish({ layers, furniture }: StoreyContent, room: Room): void {
    const previous = furniture.get(room.id);
    if (previous) {
      previous.traverse((object) => this.#pieces.delete(object));
      previous.removeFromParent();
      disposeAll(previous);
    }
    const roomGroup = new Group();
    this.#designs.get(room.id)?.furniture.forEach((piece, index) => {
      const model = buildFurniture(piece, room, () => this.#requestFrame());
      for (const part of model.children) this.#pieces.set(part, { room, index, piece });
      roomGroup.add(model);
    });
    furniture.set(room.id, roomGroup);
    layers.furniture.add(roomGroup);
  }

  #buildDeviceMarkers(floor: Floor): Marker[] {
    const markers = floor.rooms.flatMap((room) => [
      ...this.#house.panels
        .filter((panel) => panel.location.room === room.id)
        .map((panel) => buildPanelMarker(panel, room, this.#isRoomPanel(panel.id))),
      ...this.#house.devices
        .filter(({ location }) => location && "room" in location && location.room === room.id)
        .map((device) => buildDeviceMarker(device, room, floor)),
    ]);
    return markers.filter((marker) => marker !== undefined);
  }

  /** A panel that holds nothing but terminals. */
  #isRoomPanel(panelId: string): boolean {
    const mounted = this.#house.devices.filter(
      ({ location }) => location && "panel" in location && location.panel === panelId,
    );
    return mounted.length > 0 && mounted.every((device) => device.type === "terminal");
  }

  #applyLayers(): void {
    for (const [layer, group] of Object.entries(this.#content?.layers ?? {})) {
      group.visible = !this.#hiddenLayers.has(layer as Layer);
    }
    this.#showOverlay();
    this.#requestFrame();
  }

  #applyHighlights(): void {
    const { relations } = this.#dependencies;
    const other = relations.size > 0 ? "faded" : "none";
    for (const marker of this.#content?.markers ?? []) {
      marker.setHighlight(relations.get(marker.id) ?? other);
    }
    this.#buildOverlay();
    this.#requestFrame();
  }

  #buildOverlay(): void {
    if (this.#overlay) {
      this.#overlay.removeFromParent();
      disposeDependencyOverlay(this.#overlay);
    }
    const { relations, links } = this.#dependencies;
    const positions = new Map(
      (this.#content?.markers ?? [])
        .filter(({ group }) => group.parent === this.#content?.layers.devices)
        .map(({ id, group }) => [id, group.position.clone().multiplyScalar(METRES_PER_CM)]),
    );
    const dots = [...positions].flatMap(([id, position]) => {
      const relation = relations.get(id);
      return relation ? [{ position, relation }] : [];
    });
    const arcs = links.flatMap(({ from, to, relation }) => {
      const [start, end] = [positions.get(from), positions.get(to)];
      return start && end ? [{ from: start, to: end, relation }] : [];
    });
    this.#overlay = buildDependencyOverlay(dots, arcs);
    this.#scene.add(this.#overlay);
    this.#showOverlay();
  }

  /** Only from above. Close to a wall an arc could be mistaken for the path of a cable. */
  #showOverlay(): void {
    if (!this.#overlay) return;
    this.#overlay.visible = !this.#walk.isActive && !this.#hiddenLayers.has("devices");
  }

  #setFieldOfView(degrees: number): void {
    this.#camera.fov = degrees;
    this.#camera.updateProjectionMatrix();
  }

  #listenForClicks(): void {
    const canvas = this.#renderer.domElement;
    let pressedAt = new Vector2(Number.NaN, Number.NaN);
    canvas.addEventListener("pointerdown", (event) => {
      pressedAt = new Vector2(event.clientX, event.clientY);
    });
    canvas.addEventListener("pointerup", (event) => {
      const distance = pressedAt.distanceTo(new Vector2(event.clientX, event.clientY));
      if (distance > CLICK_TOLERANCE_PIXELS) return;
      if (this.#arranger.isActive) this.#arranger.pickSurface(event);
      else this.#handleClick(event);
    });
  }

  /** Selects or measures what was clicked. A click on the floor closes a selection, leads there or chooses the room. */
  #handleClick(event: PointerEvent): void {
    const raycaster = this.#aimAt(event);
    const id = this.#idAt(raycaster);
    const target = id === undefined ? this.#arranger.targetAt(raycaster) : undefined;
    const isSelectionOpen = this.#dependencies.relations.size > 0;
    if (id !== undefined || isSelectionOpen) this.#events.onSelect(id);
    if (id !== undefined) return;
    if (target) {
      this.#events.onMeasure(target);
      return;
    }

    const spot = this.#floorSpotAt(raycaster);
    if (!spot) this.#events.onMeasure(undefined);
    const previous = this.#lastFloorClick;
    this.#lastFloorClick = spot && { roomId: spot.roomId, time: event.timeStamp };
    if (!spot || isSelectionOpen) return;
    if (this.#walk.isActive) {
      this.#walk.walkTo(spot.position);
      return;
    }
    const isDoubleClick =
      previous?.roomId === spot.roomId && event.timeStamp - previous.time < DOUBLE_CLICK_MS;
    this.#events.onPickRoom(spot.roomId, isDoubleClick);
  }

  #aimAt(event: PointerEvent): Raycaster {
    const bounds = this.#renderer.domElement.getBoundingClientRect();
    const x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
    const y = 1 - ((event.clientY - bounds.top) / bounds.height) * 2;
    const raycaster = new Raycaster();
    raycaster.setFromCamera(new Vector2(x, y), this.#camera);
    return raycaster;
  }

  /** The visible spot on the floor under the pointer, unless a wall is in front of it. */
  #floorSpotAt(raycaster: Raycaster): { roomId: string; position: PlanPoint } | undefined {
    if (!this.#content) return undefined;
    const { walls, floors } = this.#content;
    const hit = raycaster.intersectObjects([...floors.keys()], false)[0];
    const wallDistance = raycaster.intersectObjects(walls, false)[0]?.distance ?? Infinity;
    const roomId = hit && floors.get(hit.object as Mesh);
    if (!hit || roomId === undefined || hit.distance > wallDistance) return undefined;
    return { roomId, position: [hit.point.x / METRES_PER_CM, hit.point.z / METRES_PER_CM] };
  }

  /** Id of the device under the pointer, otherwise of the cable there. */
  #idAt(raycaster: Raycaster): string | undefined {
    if (!this.#content) return undefined;

    const { walls, layers, markers } = this.#content;
    const wallDistance = raycaster.intersectObjects(walls, false)[0]?.distance ?? Infinity;
    const nearestIn = (layer: Group, maxDistance: number): string | undefined => {
      if (!layer.visible) return undefined;
      const candidates = markers.filter((marker) => marker.group.parent === layer);
      const hits = raycaster.intersectObjects(
        candidates.flatMap((marker) => marker.hitTarget),
        false,
      );
      const hit = layer === layers.devices ? bestAimed(raycaster, hits) : hits[0];
      if (!hit || hit.distance > maxDistance) return undefined;
      return candidates.find((marker) => marker.hitTarget.some((mesh) => mesh === hit.object))?.id;
    };
    return (
      nearestIn(layers.devices, wallDistance + HIDDEN_BEHIND_WALL_M) ??
      this.#missedDevice(raycaster, wallDistance) ??
      nearestIn(layers.cables, Infinity)
    );
  }

  /** Inside a room everything is large enough to be hit. */
  #missedDevice({ ray }: Raycaster, wallDistance: number): string | undefined {
    if (!this.#content?.layers.devices.visible || this.#walk.isActive) return undefined;
    const { layers, markers } = this.#content;
    const visible = markers
      .filter(({ group }) => group.parent === layers.devices)
      .map(({ id, group }) => ({ id, position: group.getWorldPosition(new Vector3()) }))
      .filter(
        ({ position }) => position.distanceTo(ray.origin) < wallDistance + HIDDEN_BEHIND_WALL_M,
      );
    const radiansPerPixel = (this.#camera.fov * Math.PI) / 180 / this.#host.clientHeight;
    return narrowlyMissed(ray, visible, MISSED_BY_PIXELS * radiansPerPixel)?.id;
  }

  #followTheme(): void {
    const applyBackground = (): void => {
      this.#scene.background = themeColor("--paper");
      this.#requestFrame();
    };
    applyBackground();
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyBackground);
  }

  #resize(): void {
    const { clientWidth, clientHeight } = this.#host;
    // The view is hidden while another tab is open.
    if (clientWidth === 0 || clientHeight === 0) return;
    this.#camera.aspect = clientWidth / clientHeight;
    this.#camera.updateProjectionMatrix();
    this.#renderer.setSize(clientWidth, clientHeight);
    // Before the first layout the proportions of the view were unknown, so frame the area again.
    if (!this.#hasSize && this.#framed && !this.#walk.isActive)
      this.frame(this.#framed.corners, this.#framed.angle);
    this.#hasSize = true;
    this.#draw();
  }

  #requestFrame(): void {
    if (this.#isFrameRequested) return;
    this.#isFrameRequested = true;
    requestAnimationFrame((time) => {
      this.#isFrameRequested = false;
      this.#walk.update(time);
      this.#reportRoomChange();
      this.#draw();
      if (this.#walk.isMoving) this.#requestFrame();
    });
  }

  #reportRoomChange(): void {
    if (!this.#walk.isActive) return;
    const { position } = this.#walk;
    const room = this.#floor?.rooms.find((candidate) => isInside(position, candidate.corners));
    // Inside a doorway the visitor is in no room; the last one stays the current one.
    if (!room || room.id === this.#visitedRoomId) return;
    this.#visitedRoomId = room.id;
    this.#events.onEnterRoom(room.id);
  }

  #draw(): void {
    this.#renderer.render(this.#scene, this.#camera);
  }
}

/** `add()` without arguments logs an error in three.js, so empty lists need a loop. */
function addAll(parent: Group, children: Object3D[]): void {
  for (const child of children) parent.add(child);
}

/** Frees graphics memory; three.js does not do that on its own. */
function disposeAll(root: Object3D): void {
  root.traverse((object) => {
    if (!(object instanceof Mesh || object instanceof LineSegments)) return;
    object.geometry.dispose();
    disposeMaterial(object);
  });
}
