/** Stores uploaded wallpaper and flooring images. */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

export type TextureResult = { status: "saved"; file: string } | { status: "exists" };

/** The page converts every image to JPEG, so nothing else has to be accepted. */
const FILE_NAME = /^[a-z0-9][a-z0-9-]{0,59}\.jpg$/;
const JPEG_START = Buffer.from([0xff, 0xd8, 0xff]);

export function isTextureName(name: string): boolean {
  return FILE_NAME.test(name);
}

/** Looks at the content, because name and Content-Type can claim anything. */
export function isJpeg(bytes: Buffer): boolean {
  return bytes.subarray(0, JPEG_START.length).equals(JPEG_START);
}

/** Never replaces an existing image, because other rooms may use it. */
export async function saveTexture(
  houseDir: string,
  name: string,
  bytes: Buffer,
): Promise<TextureResult> {
  const folder = join(houseDir, "assets", "textures");
  await mkdir(folder, { recursive: true });
  try {
    await writeFile(join(folder, name), bytes, { flag: "wx" });
  } catch (cause) {
    const isExisting = cause instanceof Error && "code" in cause && cause.code === "EEXIST";
    if (isExisting) return { status: "exists" };
    throw cause;
  }
  return { status: "saved", file: `textures/${name}` };
}
