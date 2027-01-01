/**
 * Dots and arcs that show from above what belongs to the selection. Arcs run through the air on
 * purpose: they say that two things are connected, not where a cable lies.
 */
import {
  CanvasTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  QuadraticBezierCurve3,
  Sprite,
  SpriteMaterial,
  TubeGeometry,
  type Vector3,
} from "three";
import type { Relation } from "../../house/dependencies.ts";
import { RELATION_COLORS } from "./relationColors.ts";

export interface OverlayDot {
  position: Vector3;
  relation: Relation | "selected";
}

export interface OverlayArc {
  from: Vector3;
  to: Vector3;
  relation: Relation;
}

/** Share of the height of the picture, whatever the distance is. */
const DOT_SIZE = 0.022;
const SELECTED_DOT_SIZE = 0.034;
const ARC_RADIUS_M = 0.022;
const ARC_LIFT_M = 0.5;
const ARC_LIFT_PER_M = 0.12;
const TEXTURE_PIXELS = 64;

/** @param dots and arcs in metres */
export function buildDependencyOverlay(dots: OverlayDot[], arcs: OverlayArc[]): Group {
  const overlay = new Group();
  for (const arc of arcs) overlay.add(buildArc(arc));
  for (const dot of dots) overlay.add(buildDot(dot));
  return overlay;
}

export function disposeDependencyOverlay(overlay: Group): void {
  overlay.traverse((object) => {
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

function buildArc({ from, to, relation }: OverlayArc): Mesh {
  const middle = from.clone().lerp(to, 0.5);
  // A curve of this kind reaches only half the height of its middle point.
  middle.y = Math.max(from.y, to.y) + 2 * (ARC_LIFT_M + ARC_LIFT_PER_M * from.distanceTo(to));
  const curve = new QuadraticBezierCurve3(from, middle, to);
  const material = new MeshBasicMaterial({
    color: RELATION_COLORS[relation],
    depthTest: false,
    transparent: true,
    opacity: 0.85,
  });
  const arc = new Mesh(new TubeGeometry(curve, 28, ARC_RADIUS_M, 6), material);
  arc.renderOrder = 2;
  return arc;
}

function buildDot({ position, relation }: OverlayDot): Sprite {
  const material = new SpriteMaterial({
    map: dotTexture(RELATION_COLORS[relation]),
    depthTest: false,
    sizeAttenuation: false,
  });
  const dot = new Sprite(material);
  dot.position.copy(position);
  dot.scale.setScalar(relation === "selected" ? SELECTED_DOT_SIZE : DOT_SIZE);
  dot.renderOrder = relation === "selected" ? 4 : 3;
  return dot;
}

/** Light ring around the color, so that the dot stands out from floors of any color. */
function dotTexture(color: string): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = TEXTURE_PIXELS;
  canvas.height = TEXTURE_PIXELS;
  const context = canvas.getContext("2d");
  const middle = TEXTURE_PIXELS / 2;
  for (const [fill, radius] of [
    ["#2d2a3b", 1],
    ["#ffffff", 0.9],
    [color, 0.68],
  ] as const) {
    if (!context) break;
    context.fillStyle = fill;
    context.beginPath();
    context.arc(middle, middle, middle * radius, 0, 2 * Math.PI);
    context.fill();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = "srgb";
  return texture;
}
