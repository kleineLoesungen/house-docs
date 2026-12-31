/**
 * Variants of a room: ideas that are kept next to each other in one design file.
 * The active one is stored at the top of the file and shown when the page is opened.
 * Variants are addressed by name; `undefined` means the active one.
 */
import type { DesignFile, RoomDesign, Variant } from "./schema.ts";

export interface VariantLabel {
  name: string;
  isActive: boolean;
}

export function emptyDesignFile(room: string): DesignFile {
  return { room, walls: {}, furniture: [], variants: [] };
}

/** @param activeName name of the active variant as long as the file contains none */
export function listVariants(file: DesignFile, activeName: string): VariantLabel[] {
  return [
    { name: file.name ?? activeName, isActive: true },
    ...file.variants.map(({ name }) => ({ name, isActive: false })),
  ].sort((a, b) => a.name.localeCompare(b.name, "de", { numeric: true }));
}

/** What the room looks like in a variant. Unknown names lead to undefined. */
export function lookOf(file: DesignFile, variantName: string | undefined): RoomDesign | undefined {
  const source =
    variantName === undefined ? file : file.variants.find(({ name }) => name === variantName);
  if (!source) return undefined;
  const { floor, walls, furniture } = source;
  return { room: file.room, floor, walls, furniture };
}

export function withLook(
  file: DesignFile,
  variantName: string | undefined,
  { floor, walls, furniture }: RoomDesign,
): DesignFile {
  if (variantName === undefined) return { ...file, floor, walls, furniture };
  const variants = file.variants.map((variant) =>
    variant.name === variantName ? { ...variant, floor, walls, furniture } : variant,
  );
  return { ...file, variants };
}

export function addVariant(file: DesignFile, name: string, look: RoomDesign): DesignFile {
  const { floor, walls, furniture } = look;
  return { ...file, variants: [...file.variants, { name, floor, walls, furniture }] };
}

export function removeVariant(file: DesignFile, variantName: string): DesignFile {
  return { ...file, variants: file.variants.filter(({ name }) => name !== variantName) };
}

export function renameVariant(
  file: DesignFile,
  variantName: string | undefined,
  newName: string,
): DesignFile {
  if (variantName === undefined) return { ...file, name: newName };
  const variants = file.variants.map((variant) =>
    variant.name === variantName ? { ...variant, name: newName } : variant,
  );
  return { ...file, variants };
}

/** The chosen variant and the active one change places, so nothing gets lost. */
export function activateVariant(
  file: DesignFile,
  variantName: string,
  activeName: string,
): DesignFile {
  const chosen = file.variants.find(({ name }) => name === variantName);
  if (!chosen) return file;
  const { floor, walls, furniture } = file;
  const previous: Variant = { name: file.name ?? activeName, floor, walls, furniture };
  return {
    room: file.room,
    ...chosen,
    variants: file.variants.map((variant) => (variant === chosen ? previous : variant)),
  };
}
