/** Dimension lines with their length, like on a building plan. */
import {
  CanvasTexture,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  type PerspectiveCamera,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector3,
} from "three";
import type { Measurement, SpacePoint } from "../../house/measure.ts";
import { lengthText } from "../measureTexts.ts";

const METRES_PER_CM = 0.01;
/** Unlike cables (blue), highlights (orange) and usual wall colors. */
const LINE_COLOR = "#c2185b";
const TEXT_COLOR = "#7d0f3b";
const LINE_RADIUS_M = 0.006;
const END_RADIUS_M = 0.02;
const END_LENGTH_M = 0.008;
const LABEL_HEIGHT_PIXELS = 24;
/** Drawn larger than shown, so that the text stays sharp on dense screens. */
const LABEL_RESOLUTION = 3;
/** After everything else, because the lines shine through walls and furniture. */
const LINE_ORDER = 2;
const LABEL_ORDER = 3;
const UP = new Vector3(0, 1, 0);

/** The result uses metres, unlike the content of a storey, because labels must not be scaled. */
export function buildDimensionLines({ dimensions, isEstimate }: Measurement): Group {
  const group = new Group();
  for (const { line, centimetres } of dimensions) {
    if (!line) continue;
    const [from, to] = [toMetres(line[0]), toMetres(line[1])];
    for (const part of buildLine(from, to)) group.add(part);
    group.add(buildLabel(lengthText(centimetres, isEstimate), from, to));
  }
  return group;
}

/** Frees graphics memory; three.js does not do that on its own. */
export function disposeDimensionLines(group: Object3D): void {
  group.traverse((object) => {
    if (object instanceof Mesh) {
      object.geometry.dispose();
      object.material.dispose();
    }
    if (object instanceof Sprite) {
      object.material.map?.dispose();
      object.material.dispose();
    }
  });
}

/** A thin rod with a small disc at each end. */
function buildLine(from: Vector3, to: Vector3): Mesh[] {
  const direction = to.clone().sub(from).normalize();
  const middle = from.clone().add(to).multiplyScalar(0.5);
  const build = (center: Vector3, radius: number, length: number): Mesh => {
    const material = new MeshBasicMaterial({
      color: LINE_COLOR,
      depthTest: false,
      transparent: true,
    });
    const mesh = new Mesh(new CylinderGeometry(radius, radius, length, 12), material);
    mesh.position.copy(center);
    mesh.quaternion.setFromUnitVectors(UP, direction);
    mesh.renderOrder = LINE_ORDER;
    return mesh;
  };
  return [
    build(middle, LINE_RADIUS_M, from.distanceTo(to)),
    build(from, END_RADIUS_M, END_LENGTH_M),
    build(to, END_RADIUS_M, END_LENGTH_M),
  ];
}

/** Always faces the viewer and has the same size on screen at every distance. */
function buildLabel(text: string, from: Vector3, to: Vector3): Sprite {
  const { texture, aspect } = drawLabel(text);
  const material = new SpriteMaterial({
    map: texture,
    depthTest: false,
    sizeAttenuation: false,
    toneMapped: false,
  });
  const label = new Sprite(material);
  label.position.copy(from).add(to).multiplyScalar(0.5);
  label.renderOrder = LABEL_ORDER;
  // Beside upright lines and above all others, so that short lines stay visible.
  const isUpright = Math.abs(to.y - from.y) > from.distanceTo(to) / 2;
  label.center.set(isUpright ? -0.12 : 0.5, isUpright ? 0.5 : -0.3);
  label.onBeforeRender = (renderer, _scene, camera) => {
    const { fov } = camera as PerspectiveCamera;
    const viewHeight = 2 * Math.tan((fov * Math.PI) / 360);
    const height = (LABEL_HEIGHT_PIXELS / renderer.domElement.clientHeight) * viewHeight;
    label.scale.set(height * aspect, height, 1);
    label.updateMatrixWorld();
  };
  return label;
}

function drawLabel(text: string): { texture: CanvasTexture; aspect: number } {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D is not available");
  const height = LABEL_HEIGHT_PIXELS * LABEL_RESOLUTION;
  const font = `600 ${height * 0.58}px system-ui, sans-serif`;
  context.font = font;
  canvas.width = Math.ceil(context.measureText(text).width + height * 0.6);
  canvas.height = height;
  // Changing the size of a canvas resets its font.
  context.font = font;
  context.fillStyle = "#ffffff";
  context.beginPath();
  context.roundRect(0, 0, canvas.width, height, height * 0.22);
  context.fill();
  context.fillStyle = TEXT_COLOR;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(text, canvas.width / 2, height / 2);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return { texture, aspect: canvas.width / height };
}

function toMetres([x, height, y]: SpacePoint): Vector3 {
  return new Vector3(x, height, y).multiplyScalar(METRES_PER_CM);
}
