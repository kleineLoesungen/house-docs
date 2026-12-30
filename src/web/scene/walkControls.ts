/** Looking around by dragging, walking with the keyboard or by clicking on the floor. */
import { type PerspectiveCamera, Vector3 } from "three";
import type { Floor, PlanPoint } from "../../house/schema.ts";
import { findObstacles, type Obstacle, type Standpoint, walkTowards } from "../../house/walking.ts";

const METRES_PER_CM = 0.01;
const EYE_HEIGHT_CM = 160;
const WALKING_SPEED_CM_PER_SECOND = 220;
const TURNING_SPEED_PER_SECOND = 1.8;
const LOOK_RADIANS_PER_PIXEL = 0.004;
const MAX_PITCH = 1.3;
/** After a pause of the browser the visitor must not jump through the house. */
const MAX_FRAME_SECONDS = 0.1;
const ARRIVED_CM = 3;

type Action = "forward" | "back" | "left" | "right" | "turnLeft" | "turnRight";

/** Physical keys, so that WASD keeps its shape on every keyboard layout. */
const KEY_ACTIONS: Record<string, Action> = {
  KeyW: "forward",
  KeyS: "back",
  KeyA: "left",
  KeyD: "right",
  ArrowUp: "forward",
  ArrowDown: "back",
  ArrowLeft: "turnLeft",
  ArrowRight: "turnRight",
};

export class WalkControls {
  readonly #camera: PerspectiveCamera;
  readonly #canvas: HTMLCanvasElement;
  readonly #requestFrame: () => void;
  readonly #pressed = new Set<Action>();
  #obstacles: Obstacle[] = [];
  #position: PlanPoint = [0, 0];
  #target?: PlanPoint;
  /** Turn to the left in radians; 0 looks up on the plan. */
  #yaw = 0;
  #pitch = 0;
  #lastFrameTime?: number;
  #isActive = false;

  constructor(camera: PerspectiveCamera, canvas: HTMLCanvasElement, requestFrame: () => void) {
    this.#camera = camera;
    this.#canvas = canvas;
    this.#requestFrame = requestFrame;
    this.#listenForDragging();
    this.#listenForKeys();
  }

  get isActive(): boolean {
    return this.#isActive;
  }

  get position(): PlanPoint {
    return this.#position;
  }

  get isMoving(): boolean {
    return this.#isActive && (this.#pressed.size > 0 || this.#target !== undefined);
  }

  start(floor: Floor, { position, lookAt }: Standpoint): void {
    this.#obstacles = findObstacles(floor);
    this.#position = position;
    this.#yaw = Math.atan2(position[0] - lookAt[0], position[1] - lookAt[1]);
    this.#pitch = 0;
    this.#isActive = true;
    this.#stopMoving();
    this.#placeCamera();
  }

  stop(): void {
    this.#isActive = false;
    this.#stopMoving();
  }

  walkTo(target: PlanPoint): void {
    this.#target = target;
    this.#requestFrame();
  }

  /** Moves the visitor on by the time since the last frame. Call before drawing. */
  update(time: number): void {
    if (!this.isMoving) {
      this.#lastFrameTime = undefined;
      return;
    }
    const elapsed = (time - (this.#lastFrameTime ?? time)) / 1000;
    const seconds = Math.min(elapsed, MAX_FRAME_SECONDS);
    this.#lastFrameTime = time;

    this.#yaw += this.#direction("turnLeft", "turnRight") * TURNING_SPEED_PER_SECOND * seconds;
    const distance = WALKING_SPEED_CM_PER_SECOND * seconds;
    if (this.#target) this.#walkToTarget(this.#target, distance);
    else this.#walkWithKeys(distance);
    this.#placeCamera();
  }

  #walkToTarget(target: PlanPoint, distance: number): void {
    const before = this.#position;
    const remaining = distanceBetween(before, target);
    if (distance === 0) return;
    const share = Math.min(1, distance / remaining);
    const next: PlanPoint = [
      before[0] + (target[0] - before[0]) * share,
      before[1] + (target[1] - before[1]) * share,
    ];
    this.#position = walkTowards(this.#obstacles, before, next);
    const progress = remaining - distanceBetween(this.#position, target);
    const isStuck = progress < distance * 0.05;
    const hasArrived = remaining - progress < ARRIVED_CM;
    if (isStuck || hasArrived) this.#target = undefined;
  }

  #walkWithKeys(distance: number): void {
    const forward = this.#direction("forward", "back");
    const sideways = this.#direction("right", "left");
    const length = Math.hypot(forward, sideways);
    if (length === 0 || distance === 0) return;
    const x = (-Math.sin(this.#yaw) * forward + Math.cos(this.#yaw) * sideways) / length;
    const y = (-Math.cos(this.#yaw) * forward - Math.sin(this.#yaw) * sideways) / length;
    this.#position = walkTowards(this.#obstacles, this.#position, [
      this.#position[0] + x * distance,
      this.#position[1] + y * distance,
    ]);
  }

  /** 1, -1 or 0 when neither or both keys are pressed. */
  #direction(positive: Action, negative: Action): number {
    return Number(this.#pressed.has(positive)) - Number(this.#pressed.has(negative));
  }

  #placeCamera(): void {
    const [x, y] = this.#position;
    this.#camera.position.set(x, EYE_HEIGHT_CM, y).multiplyScalar(METRES_PER_CM);
    const horizontal = Math.cos(this.#pitch);
    const viewDirection = new Vector3(
      -Math.sin(this.#yaw) * horizontal,
      Math.sin(this.#pitch),
      -Math.cos(this.#yaw) * horizontal,
    );
    this.#camera.lookAt(viewDirection.add(this.#camera.position));
    this.#requestFrame();
  }

  #stopMoving(): void {
    this.#pressed.clear();
    this.#target = undefined;
    this.#lastFrameTime = undefined;
  }

  #listenForDragging(): void {
    let last: { x: number; y: number } | undefined;
    this.#canvas.addEventListener("pointerdown", (event) => {
      if (!this.#isActive) return;
      last = { x: event.clientX, y: event.clientY };
      this.#canvas.setPointerCapture(event.pointerId);
    });
    this.#canvas.addEventListener("pointermove", (event) => {
      if (!this.#isActive || !last) return;
      // The picture follows the pointer, as if the room itself were dragged.
      this.#yaw += (event.clientX - last.x) * LOOK_RADIANS_PER_PIXEL;
      const pitch = this.#pitch + (event.clientY - last.y) * LOOK_RADIANS_PER_PIXEL;
      this.#pitch = Math.min(Math.max(pitch, -MAX_PITCH), MAX_PITCH);
      last = { x: event.clientX, y: event.clientY };
      this.#placeCamera();
    });
    for (const type of ["pointerup", "pointercancel"] as const) {
      this.#canvas.addEventListener(type, () => {
        last = undefined;
      });
    }
  }

  #listenForKeys(): void {
    window.addEventListener("keydown", (event) => {
      const action = KEY_ACTIONS[event.code];
      if (!action || !this.#acceptsKeys(event)) return;
      event.preventDefault();
      this.#target = undefined;
      this.#pressed.add(action);
      this.#requestFrame();
    });
    window.addEventListener("keyup", (event) => {
      const action = KEY_ACTIONS[event.code];
      if (action) this.#pressed.delete(action);
    });
    // Without this, a key held while switching windows would never be released.
    window.addEventListener("blur", () => this.#pressed.clear());
  }

  /** Not while typing, not with shortcuts such as Ctrl+S, and not while another view is open. */
  #acceptsKeys(event: KeyboardEvent): boolean {
    const isTyping = event.target instanceof HTMLInputElement && event.target.type === "search";
    const isShortcut = event.ctrlKey || event.metaKey || event.altKey;
    return this.#isActive && this.#canvas.isConnected && !isTyping && !isShortcut;
  }
}

function distanceBetween(a: PlanPoint, b: PlanPoint): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}
