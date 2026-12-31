/** Requests that change designs and textures. */
import type { RoomDesign } from "../../house/schema.ts";

const MAX_IMAGE_PIXELS = 2048;
const JPEG_QUALITY = 0.85;
const MAX_NAME_LENGTH = 50;
const MAX_NAME_ATTEMPTS = 50;

export class RequestError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`Server answered ${status}`);
    this.status = status;
  }
}

/** The server lacks the rights to write into the house folder. */
export function isFolderNotWritable(cause: unknown): boolean {
  return cause instanceof RequestError && cause.status === 503;
}

/** @throws RequestError, with status 412 if the design was changed somewhere else */
export async function putDesign(design: RoomDesign, revision: string): Promise<string> {
  const response = await fetch(`/api/v1/designs/${encodeURIComponent(design.room)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", "If-Match": `"${revision}"` },
    body: JSON.stringify(design),
  });
  if (!response.ok) throw new RequestError(response.status);
  return (await response.json()).revision;
}

/**
 * Uploads a photo as texture. It is redrawn first: that shrinks it and removes
 * hidden data such as the place where the photo was taken.
 * @returns path below assets/
 */
export async function uploadTexture(image: File): Promise<string> {
  const jpeg = await toJpeg(image);
  const baseName = fileNameFor(image.name);
  for (let attempt = 1; attempt <= MAX_NAME_ATTEMPTS; attempt += 1) {
    const name = attempt === 1 ? baseName : `${baseName}-${attempt}`;
    const response = await fetch(`/api/v1/textures/${name}.jpg`, {
      method: "PUT",
      headers: { "Content-Type": "image/jpeg" },
      body: jpeg,
    });
    if (response.ok) return (await response.json()).file;
    const isNameTaken = response.status === 409;
    if (!isNameTaken) throw new RequestError(response.status);
  }
  throw new Error("No free file name found");
}

async function toJpeg(image: File): Promise<Blob> {
  const bitmap = await createImageBitmap(image);
  const scale = Math.min(1, MAX_IMAGE_PIXELS / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D is not available");
  // JPEG has no transparency; without this, transparent areas would turn black.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => {
    const onDone = (blob: Blob | null): void =>
      blob ? resolve(blob) : reject(new Error("Image could not be converted"));
    canvas.toBlob(onDone, "image/jpeg", JPEG_QUALITY);
  });
}

/** Example: "Tapete Grün (2).PNG" becomes "tapete-grun-2". */
export function fileNameFor(originalName: string): string {
  const name = originalName
    .replace(/\.[^.]*$/, "")
    .toLowerCase()
    .replaceAll("ß", "ss")
    // Splits "ü" into "u" and its dots, which the next step removes.
    .normalize("NFD")
    .replace(/\p{Mark}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, MAX_NAME_LENGTH)
    .replace(/^-|-$/g, "");
  return name || "bild";
}
