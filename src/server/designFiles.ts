/** Writes room designs back to their YAML files. Floor plans and electrical files are never written. */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Document } from "yaml";
import { findRoom } from "../house/house.ts";
import { designFileSchema, type Furniture, type RoomDesign } from "../house/schema.ts";
import { listFiles, loadHouse, readYaml, revisionOf } from "./loadHouse.ts";

/** Revision to send for a room that has no design file yet. */
export const NO_REVISION = "new";

export type SaveResult =
  | { status: "saved"; revision: string }
  /** The files contain errors, so it is unclear what would be overwritten. */
  | { status: "house_invalid" }
  | { status: "unknown_room" }
  /** Somebody else has changed the design in the meantime. */
  | { status: "outdated" };

export class DesignFiles {
  readonly #houseDir: string;
  /** Saves run one after the other; otherwise two could both pass the revision check. */
  #lastSave: Promise<unknown> = Promise.resolve();

  constructor(houseDir: string) {
    this.#houseDir = houseDir;
  }

  /** @param expectedRevision revision on which the change is based */
  save(design: RoomDesign, expectedRevision: string): Promise<SaveResult> {
    const save = this.#lastSave.then(() => this.#saveNow(design, expectedRevision));
    // A failed save is reported to its caller and must not block the following ones.
    this.#lastSave = save.catch(() => undefined);
    return save;
  }

  async #saveNow(design: RoomDesign, expectedRevision: string): Promise<SaveResult> {
    const { house, revisions } = await loadHouse(this.#houseDir);
    if (!house) return { status: "house_invalid" };
    if (!findRoom(house, design.room)) return { status: "unknown_room" };
    const currentRevision = revisions[design.room] ?? NO_REVISION;
    if (currentRevision !== expectedRevision) return { status: "outdated" };

    const files = await this.#listDesignFiles();
    const ownFiles = files.filter((file) => file.room === design.room);
    if (ownFiles.length > 1) return { status: "house_invalid" };
    const ownFile = ownFiles[0]?.file;
    const file =
      ownFile ??
      unusedFileName(
        design.room,
        files.map((other) => other.file),
      );
    const path = join(this.#houseDir, file);
    const header = ownFile ? readHeader(await readFile(path, "utf8")) : "";
    await writeAtomically(path, header + formatDesign(design));
    return { status: "saved", revision: revisionOf(design) };
  }

  async #listDesignFiles(): Promise<{ file: string; room: string }[]> {
    await mkdir(join(this.#houseDir, "design"), { recursive: true });
    const files = await listFiles(this.#houseDir, "design");
    const designFiles = files.filter((file) => /\.ya?ml$/.test(file));
    const results = await Promise.all(
      designFiles.map(async (file) => ({
        file,
        result: await readYaml(this.#houseDir, file, designFileSchema),
      })),
    );
    return results.flatMap(({ file, result }) =>
      "value" in result ? [{ file, room: result.value.room }] : [],
    );
  }
}

/** A file named after this room may already hold the design of another one. */
function unusedFileName(roomId: string, usedFiles: string[]): string {
  // macOS and Windows treat "Hall.yaml" and "hall.yaml" as the same file.
  const isUsed = (name: string): boolean =>
    usedFiles.some((used) => used.toLowerCase() === name.toLowerCase());
  let file = `design/${roomId}.yaml`;
  for (let number = 2; isUsed(file); number += 1) file = `design/${roomId}-${number}.yaml`;
  return file;
}

/** Compact YAML with one line per wall and piece of furniture. */
export function formatDesign(design: RoomDesign): string {
  const document = new Document({ room: design.room });
  const inOneLine = (value: unknown) => document.createNode(value, { flow: true });
  if (design.floor) document.set("floor", inOneLine(design.floor));

  const walls = Object.entries(design.walls).filter(([, finish]) => finish !== undefined);
  if (walls.length > 0) {
    const lines = walls.map(([letter, finish]) => [letter, inOneLine(finish)]);
    document.set("walls", document.createNode(Object.fromEntries(lines)));
  }
  if (design.furniture.length > 0) {
    const lines = design.furniture.map((piece) => inOneLine(withoutDefaults(piece)));
    document.set("furniture", document.createNode(lines));
  }
  return document.toString({ lineWidth: 0 });
}

function withoutDefaults({ rotation, lift, locked, ...piece }: Furniture): Partial<Furniture> {
  return {
    ...piece,
    ...(rotation === 0 ? {} : { rotation }),
    ...(lift === 0 ? {} : { lift }),
    ...(locked ? { locked } : {}),
  };
}

/** Comment and empty lines at the top of a file. Comments further down cannot be kept. */
function readHeader(text: string): string {
  return text.match(/^(?:[ \t]*(?:#.*)?\r?\n)*/)?.[0] ?? "";
}

/** A crash while writing must not leave half a file, so a complete one replaces the old. */
async function writeAtomically(path: string, text: string): Promise<void> {
  const temporaryPath = `${path}.tmp`;
  await writeFile(temporaryPath, text, "utf8");
  await rename(temporaryPath, path);
}
