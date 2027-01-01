/** Turns a finish from the design files into a material. Texture coordinates are centimetres. */
import {
  CanvasTexture,
  Color,
  type LineSegments,
  type Material,
  type Mesh,
  MeshLambertMaterial,
  RepeatWrapping,
  type Side,
  SRGBColorSpace,
  Texture,
  TextureLoader,
} from "three";
import type { Finish } from "../../house/schema.ts";

type Stripes = Extract<Finish, { type: "stripes" }>;

const PIXELS_PER_CM = 4;
const MAX_TEXTURE_PIXELS = 4096;
const ACROSS_STRIPE_PIXELS = 4;
/** Images never change under the same name, so they can be kept. */
const loadedImages = new Map<string, HTMLImageElement>();

/** @param onLoad called when an image has arrived and the scene must be drawn again */
export function finishMaterial(
  finish: Finish,
  side: Side,
  onLoad: () => void,
): MeshLambertMaterial {
  if (finish.type === "paint") return new MeshLambertMaterial({ color: finish.color, side });
  if (finish.type === "stripes") {
    return new MeshLambertMaterial({ map: stripesTexture(finish), side });
  }
  const texture = imageTexture(finish.file, onLoad);
  return new MeshLambertMaterial({ map: tiled(texture, finish.width, finish.height), side });
}

/** Furniture is built again with every step while it is dragged; known images must not flicker. */
function imageTexture(file: string, onLoad: () => void): Texture {
  const loaded = loadedImages.get(file);
  if (loaded) {
    const texture = new Texture(loaded);
    texture.needsUpdate = true;
    return texture;
  }
  const url = `/files/${file.split("/").map(encodeURIComponent).join("/")}`;
  return new TextureLoader().load(url, ({ image }) => {
    loadedImages.set(file, image);
    onLoad();
  });
}

/** Frees graphics memory; three.js does not do that on its own. */
export function disposeMaterial(mesh: Mesh | LineSegments): void {
  const material = mesh.material as Material & { map?: Texture | null };
  material.map?.dispose();
  material.dispose();
}

/** Draws one repetition of the stripes. */
function stripesTexture({ stripes, direction }: Stripes): Texture {
  const period = stripes.reduce((sum, stripe) => sum + stripe.width, 0);
  const pixels = Math.min(Math.ceil(period * PIXELS_PER_CM), MAX_TEXTURE_PIXELS);
  const isVertical = direction === "vertical";
  const canvas = document.createElement("canvas");
  canvas.width = isVertical ? pixels : ACROSS_STRIPE_PIXELS;
  canvas.height = isVertical ? ACROSS_STRIPE_PIXELS : pixels;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D is not available");

  let start = 0;
  for (const { color, width } of stripes) {
    const from = (start / period) * pixels;
    const size = (width / period) * pixels;
    context.fillStyle = color;
    // The first horizontal stripe lies on the floor, but canvas rows count from the top.
    if (isVertical) context.fillRect(from, 0, size, canvas.height);
    else context.fillRect(0, pixels - from - size, canvas.width, size);
    start += width;
  }
  return tiled(new CanvasTexture(canvas), period, period);
}

function tiled(texture: Texture, width: number, height: number): Texture {
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  texture.repeat.set(1 / width, 1 / height);
  return texture;
}

/** Reads a color from the style sheet so that the 3D view follows light and dark mode. */
export function themeColor(variable: string): Color {
  const probe = document.createElement("span");
  probe.style.color = `var(${variable})`;
  document.body.append(probe);
  const color = new Color(getComputedStyle(probe).color);
  probe.remove();
  return color;
}
