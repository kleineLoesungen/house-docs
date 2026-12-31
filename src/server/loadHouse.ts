/** Reads the YAML files of a house folder. Writing happens only in designFiles.ts and textures.ts. */
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { parse } from "yaml";
import { z } from "zod";
import { checkHouse, type Issue } from "../house/check.ts";
import { assembleHouse, type House } from "../house/house.ts";
import {
  type DesignFile,
  designFileSchema,
  electricalFileSchema,
  floorSchema,
  houseFileSchema,
} from "../house/schema.ts";

z.config(z.locales.de());

export interface LoadedHouse {
  /** Missing when a file could not be read; showing half a house would be misleading. */
  house?: House;
  issues: Issue[];
  /** Per room with a design file, see `revisionOf`. */
  revisions: Record<string, string>;
  /** Images that can be used as wallpaper or flooring, as paths below `assets/`. */
  textures: string[];
}

/**
 * Loads and checks the house. Mistakes in the files are returned as issues.
 * @throws if the folder itself cannot be read
 */
export async function loadHouse(houseDir: string): Promise<LoadedHouse> {
  await readdir(houseDir);
  const issues: Issue[] = [];

  const read = async <T>(file: string, schema: z.ZodType<T>): Promise<T[]> => {
    const result = await readYaml(houseDir, file, schema);
    if ("issue" in result) issues.push(result.issue);
    return "value" in result ? [result.value] : [];
  };
  const readAll = async <T>(folder: string, schema: z.ZodType<T>): Promise<T[]> => {
    const files = await listFiles(houseDir, folder);
    const yamlFiles = files.filter((file) => /\.ya?ml$/.test(file));
    return (await Promise.all(yamlFiles.map((file) => read(file, schema)))).flat();
  };

  const [houseFile] = await read("house.yaml", houseFileSchema);
  const floors = await readAll("floors", floorSchema);
  const electrical = await readAll("electrical", electricalFileSchema);
  const designs = await readAll("design", designFileSchema);
  if (!houseFile || issues.length > 0) return { issues, revisions: {}, textures: [] };

  const house = assembleHouse({ house: houseFile, floors, electrical, designs });
  const assets = await listFiles(houseDir, "assets");
  const assetPaths = assets.map((file) => file.slice("assets/".length));
  return {
    house,
    issues: checkHouse(house, new Set(assetPaths)),
    revisions: Object.fromEntries(designs.map((design) => [design.room, revisionOf(design)])),
    textures: assetPaths.filter((path) => /^textures\/.*\.(png|jpe?g|webp)$/i.test(path)),
  };
}

/** Changes whenever the content of a design changes, but not with comments or formatting. */
export function revisionOf(design: DesignFile): string {
  return createHash("sha256").update(JSON.stringify(design)).digest("hex").slice(0, 16);
}

export async function readYaml<T>(
  houseDir: string,
  file: string,
  schema: z.ZodType<T>,
): Promise<{ value: T } | { issue: Issue }> {
  let text: string;
  try {
    text = await readFile(join(houseDir, file), "utf8");
  } catch (cause) {
    if (!isNotFound(cause)) throw cause;
    return { issue: { severity: "error", code: "missing_file", subject: file } };
  }
  try {
    // An empty file parses to null and counts as an object without entries.
    return { value: schema.parse(parse(text) ?? {}) };
  } catch (cause) {
    const detail = describeFormatError(cause);
    return { issue: { severity: "error", code: "invalid_file", subject: file, detail } };
  }
}

function describeFormatError(cause: unknown): string {
  if (cause instanceof z.ZodError) {
    return cause.issues
      .map((issue) => `${issue.path.join(".") || "(oberste Ebene)"}: ${issue.message}`)
      .join("; ");
  }
  // The yaml package reports line and column in the first line of its message.
  return cause instanceof Error ? (cause.message.split("\n")[0] ?? "") : String(cause);
}

/** Files of a subfolder with "/" as separator, sorted. A missing folder is empty. */
export async function listFiles(houseDir: string, folder: string): Promise<string[]> {
  try {
    const entries = await readdir(join(houseDir, folder), { recursive: true, withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile())
      .map((entry) => relative(houseDir, join(entry.parentPath, entry.name)))
      .map((path) => path.split(sep).join("/"))
      .sort();
  } catch (cause) {
    if (isNotFound(cause)) return [];
    throw cause;
  }
}

export function isNotFound(cause: unknown): boolean {
  return cause instanceof Error && "code" in cause && cause.code === "ENOENT";
}
