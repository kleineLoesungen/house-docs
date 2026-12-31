/** Picking surfaces and furniture with the pointer, and dragging furniture over the floor. */
import { type Camera, type Mesh, type Object3D, Plane, type Raycaster, Vector3 } from "three";
import type { Furniture, PlanPoint, Room } from "../../house/schema.ts";
import type { Selection } from "../design/selection.ts";

const METRES_PER_CM = 0.01;
/** Pointer movement below this is a click, so that selecting does not move anything. */
const DRAG_TOLERANCE_PIXELS = 4;
/** Close to eye level a tiny movement would mean metres on a horizontal plane. */
const MIN_DISTANCE_TO_EYE_LEVEL_M = 0.5;
const UP = new Vector3(0, 1, 0);

/** Lower things, such as rugs, count as floor when somebody clicks to walk there. */
const FLAT_PIECE_CM = 5;

export interface Picked {
  roomId: string;
  selection: Selection;
}

export interface PickedPiece {
  room: Room;
  index: number;
  piece: Furniture;
}

/** What the arranger needs to know about the scene. */
export interface ArrangerScene {
  aimAt(event: PointerEvent): Raycaster;
  camera: Camera;
  /** Meshes of all visible pieces. */
  pieces(): ReadonlyMap<Object3D, PickedPiece>;
  surfaces(): ReadonlyMap<Mesh, { roomId: string; surface: string }>;
}

export interface ArrangerEvents {
  onPick(roomId: string, selection: Selection): void;
  /** @param target where the centre of the piece shall be, in plan coordinates
   *  @param dragKey the same for all movements of one drag */
  onDrag(picked: PickedPiece, target: PlanPoint, dragKey: string): void;
}

interface Drag {
  picked: PickedPiece;
  plane: Plane;
  /** Point under the pointer when the drag started. */
  origin: Vector3;
  center: PlanPoint;
  pressedAt: { x: number; y: number };
  isMoving: boolean;
  key: string;
}

export class Arranger {
  isActive = false;
  readonly #host: HTMLElement;
  readonly #scene: ArrangerScene;
  readonly #events: ArrangerEvents;
  #drag?: Drag;

  constructor(host: HTMLElement, scene: ArrangerScene, events: ArrangerEvents) {
    this.#host = host;
    this.#scene = scene;
    this.#events = events;
    // In the capture phase, so that a drag of furniture does not also turn the view.
    host.addEventListener("pointerdown", (event) => this.#press(event), { capture: true });
    host.addEventListener("pointermove", (event) => this.#move(event));
    for (const type of ["pointerup", "pointercancel"] as const) {
      host.addEventListener(type, () => {
        this.#drag = undefined;
      });
    }
  }

  /** Selects the surface under the pointer. Furniture was already selected when pressing. */
  pickSurface(event: PointerEvent): void {
    const picked = this.#surfaceAt(this.#scene.aimAt(event));
    if (picked) this.#events.onPick(picked.roomId, picked.selection);
  }

  /** Furniture or wall that the ray hits. Undefined on the floor, also where a rug lies on it. */
  targetAt(raycaster: Raycaster): Picked | undefined {
    const piece = this.#pieceAt(raycaster)?.picked;
    if (piece && piece.piece.size[2] > FLAT_PIECE_CM) {
      return { roomId: piece.room.id, selection: { kind: "piece", index: piece.index } };
    }
    const surface = this.#surfaceAt(raycaster);
    const isFloor = surface?.selection.surface === "floor";
    return isFloor ? undefined : surface;
  }

  #surfaceAt(raycaster: Raycaster) {
    const surfaces = this.#scene.surfaces();
    const hit = raycaster.intersectObjects([...surfaces.keys()], false)[0];
    const picked = hit && surfaces.get(hit.object as Mesh);
    if (!picked) return undefined;
    const selection = { kind: "surface" as const, surface: picked.surface };
    return { roomId: picked.roomId, selection };
  }

  #press(event: PointerEvent): void {
    const isOnCanvas = event.target instanceof HTMLCanvasElement;
    if (!this.isActive || !isOnCanvas || event.button !== 0 || !event.isPrimary) return;
    const raycaster = this.#scene.aimAt(event);
    const found = this.#pieceAt(raycaster);
    if (!found) return;

    event.stopPropagation();
    const { picked, point } = found;
    this.#events.onPick(picked.room.id, { kind: "piece", index: picked.index });
    if (picked.piece.locked) return;
    const { corners } = picked.room;
    const [firstX, firstY] = corners[0] ?? [0, 0];
    const [x, y] = picked.piece.position;
    this.#host.setPointerCapture(event.pointerId);
    this.#drag = {
      picked,
      plane: this.#dragPlane(point, raycaster),
      origin: point,
      center: [firstX + x, firstY + y],
      pressedAt: { x: event.clientX, y: event.clientY },
      isMoving: false,
      key: `drag-${performance.now()}`,
    };
  }

  #move(event: PointerEvent): void {
    const drag = this.#drag;
    if (!drag) return;
    const { pressedAt } = drag;
    const distance = Math.hypot(event.clientX - pressedAt.x, event.clientY - pressedAt.y);
    drag.isMoving ||= distance > DRAG_TOLERANCE_PIXELS;
    if (!drag.isMoving) return;

    const point = this.#scene.aimAt(event).ray.intersectPlane(drag.plane, new Vector3());
    if (!point) return;
    const target: PlanPoint = [
      drag.center[0] + (point.x - drag.origin.x) / METRES_PER_CM,
      drag.center[1] + (point.z - drag.origin.z) / METRES_PER_CM,
    ];
    this.#events.onDrag(drag.picked, target, drag.key);
  }

  #pieceAt(raycaster: Raycaster): { picked: PickedPiece; point: Vector3 } | undefined {
    const pieces = this.#scene.pieces();
    const hit = raycaster.intersectObjects([...pieces.keys()], false)[0];
    const picked = hit && pieces.get(hit.object);
    if (!hit || !picked) return undefined;
    const surfaces = [...this.#scene.surfaces().keys()];
    const wallDistance = raycaster.intersectObjects(surfaces, false)[0]?.distance ?? Infinity;
    return hit.distance <= wallDistance ? { picked, point: hit.point } : undefined;
  }

  /** Horizontal through the grabbed point; near eye level upright, which allows sideways only. */
  #dragPlane(point: Vector3, raycaster: Raycaster): Plane {
    const eyeHeight = this.#scene.camera.position.y;
    const isNearEyeLevel = Math.abs(eyeHeight - point.y) < MIN_DISTANCE_TO_EYE_LEVEL_M;
    if (!isNearEyeLevel) return new Plane().setFromNormalAndCoplanarPoint(UP, point);
    const towardsPiece = raycaster.ray.direction.clone().setY(0).normalize();
    return new Plane().setFromNormalAndCoplanarPoint(towardsPiece, point);
  }
}
