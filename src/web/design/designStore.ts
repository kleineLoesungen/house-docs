/** Room designs while they are being edited: variants, unsaved changes, undo and saving. */
import { emptyDesign } from "../../house/design.ts";
import type { DesignFile, RoomDesign } from "../../house/schema.ts";
import {
  activateVariant,
  addVariant,
  emptyDesignFile,
  listVariants,
  lookOf,
  removeVariant,
  renameVariant,
  type VariantLabel,
  withLook,
} from "../../house/variants.ts";
import { UI } from "../../texts/de.ts";

/** Revision of a room that has no design file yet, see openapi.yaml. */
const NO_REVISION = "new";
const MAX_UNDO_STEPS = 100;
const ACTIVE_NAME = UI.variants.activeName;

/** Writes one design file and returns its new revision. */
export type SaveDesign = (file: DesignFile, revision: string) => Promise<string>;

interface UndoStep {
  /** Changes with the same key, such as typing in one field, are undone together. */
  key: string;
  previous: DesignFile;
  shownVariant: string | undefined;
}

export class DesignStore {
  readonly #files: Map<string, DesignFile>;
  readonly #saved: Map<string, DesignFile>;
  readonly #revisions: Map<string, string>;
  /** Rooms that show another variant than the active one. */
  readonly #shownVariants = new Map<string, string>();
  readonly #saveDesign: SaveDesign;
  readonly #listeners: ((design: RoomDesign) => void)[] = [];
  #undoSteps: UndoStep[] = [];

  constructor(files: DesignFile[], revisions: Record<string, string>, saveDesign: SaveDesign) {
    this.#files = new Map(files.map((file) => [file.room, file]));
    this.#saved = new Map(this.#files);
    this.#revisions = new Map(Object.entries(revisions));
    this.#saveDesign = saveDesign;
  }

  /** The variant of the room that is shown at the moment. */
  get(roomId: string): RoomDesign {
    const file = this.#file(roomId);
    return lookOf(file, this.#shownVariants.get(roomId)) ?? emptyDesign(roomId);
  }

  /** All variants of all rooms. */
  all(): RoomDesign[] {
    return [...this.#files.values()].flatMap(({ variants, ...active }) => [
      active,
      ...variants.map((variant) => ({ ...variant, room: active.room })),
    ]);
  }

  get hasUnsavedChanges(): boolean {
    return this.#unsavedFiles().length > 0;
  }

  get canUndo(): boolean {
    return this.#undoSteps.length > 0;
  }

  /** @param listener called with the shown design after every change, also after undo */
  onChange(listener: (design: RoomDesign) => void): void {
    this.#listeners.push(listener);
  }

  /** @param key consecutive changes with the same key count as one step for undo */
  change(design: RoomDesign, key: string): void {
    const shown = this.#shownVariants.get(design.room);
    this.#update(withLook(this.#file(design.room), shown, design), shown, key);
  }

  variants(roomId: string): (VariantLabel & { isShown: boolean })[] {
    const shown = this.#shownVariants.get(roomId);
    return listVariants(this.#file(roomId), ACTIVE_NAME).map((variant) => ({
      ...variant,
      isShown: variant.isActive ? shown === undefined : shown === variant.name,
    }));
  }

  showVariant(roomId: string, name: string): void {
    const isActive = this.variants(roomId).some(
      (variant) => variant.isActive && variant.name === name,
    );
    this.#set(this.#file(roomId), isActive ? undefined : name);
  }

  /**
   * Keeps what is shown as a new variant. Unsaved changes move there,
   * so the variant they were made in goes back to how it was saved.
   */
  addVariant(roomId: string): void {
    const shown = this.#shownVariants.get(roomId);
    const look = this.get(roomId);
    const original = withLook(this.#file(roomId), shown, this.#savedLook(roomId) ?? look);
    const names = new Set(this.variants(roomId).map(({ name }) => name));
    let number = 2;
    while (names.has(UI.variants.newName(number))) number += 1;
    const name = UI.variants.newName(number);
    this.#update(addVariant(original, name, look), name, stepKey());
  }

  /** Makes the shown variant the one that is shown by default. */
  activateShown(roomId: string): void {
    const shown = this.#shownVariants.get(roomId);
    if (shown === undefined) return;
    this.#update(activateVariant(this.#file(roomId), shown, ACTIVE_NAME), undefined, stepKey());
  }

  /** Throws the shown variant away. The active one cannot be removed. */
  removeShown(roomId: string): void {
    const shown = this.#shownVariants.get(roomId);
    if (shown === undefined) return;
    this.#update(removeVariant(this.#file(roomId), shown), undefined, stepKey());
  }

  /** Empty names and names of other variants are ignored. */
  renameShown(roomId: string, wantedName: string): void {
    const name = wantedName.trim();
    const isTaken = this.variants(roomId).some((variant) => variant.name === name);
    if (!name || isTaken) return;
    const shown = this.#shownVariants.get(roomId);
    const file = renameVariant(this.#file(roomId), shown, name);
    this.#update(file, shown === undefined ? undefined : name, `rename-${roomId}`);
  }

  /** Whether the shown variant differs from how it was saved. */
  isShownChanged(roomId: string): boolean {
    const saved = this.#savedLook(roomId);
    return saved !== undefined && JSON.stringify(saved) !== JSON.stringify(this.get(roomId));
  }

  /** Brings the shown variant back to how it was saved. */
  revertShown(roomId: string): void {
    const saved = this.#savedLook(roomId);
    if (saved) this.change(saved, stepKey());
  }

  undo(): void {
    const step = this.#undoSteps.pop();
    if (step) this.#set(step.previous, step.shownVariant);
  }

  /**
   * Saves all changed rooms. Stops at the first failure; rooms saved before it stay saved.
   * @throws whatever the save function throws
   */
  async save(): Promise<void> {
    for (const file of this.#unsavedFiles()) {
      const revision = this.#revisions.get(file.room) ?? NO_REVISION;
      this.#revisions.set(file.room, await this.#saveDesign(file, revision));
      this.#saved.set(file.room, file);
      this.#notify(file.room);
    }
  }

  #file(roomId: string): DesignFile {
    return this.#files.get(roomId) ?? emptyDesignFile(roomId);
  }

  /** Looks for the shown variant by name, because it may have become the active one since. */
  #savedLook(roomId: string): RoomDesign | undefined {
    const saved = this.#saved.get(roomId) ?? emptyDesignFile(roomId);
    const name = this.#shownVariants.get(roomId) ?? this.#file(roomId).name ?? ACTIVE_NAME;
    const wasActive = (saved.name ?? ACTIVE_NAME) === name;
    return lookOf(saved, wasActive ? undefined : name);
  }

  #unsavedFiles(): DesignFile[] {
    return [...this.#files.values()].filter((file) => {
      const saved = this.#saved.get(file.room) ?? emptyDesignFile(file.room);
      return comparable(file) !== comparable(saved);
    });
  }

  #update(file: DesignFile, shownVariant: string | undefined, key: string): void {
    if (this.#undoSteps.at(-1)?.key !== key) {
      const step = {
        key,
        previous: this.#file(file.room),
        shownVariant: this.#shownVariants.get(file.room),
      };
      this.#undoSteps = [...this.#undoSteps.slice(1 - MAX_UNDO_STEPS), step];
    }
    this.#set(file, shownVariant);
  }

  #set(file: DesignFile, shownVariant: string | undefined): void {
    this.#files.set(file.room, file);
    if (shownVariant === undefined) this.#shownVariants.delete(file.room);
    else this.#shownVariants.set(file.room, shownVariant);
    this.#notify(file.room);
  }

  #notify(roomId: string): void {
    const design = this.get(roomId);
    for (const listener of this.#listeners) listener(design);
  }
}

/** The same content always leads to the same text, whatever order the fields were added in. */
function comparable({ room, name, floor, walls, furniture, variants }: DesignFile): string {
  const looks = variants.map((variant) => [
    variant.name,
    variant.floor,
    variant.walls,
    variant.furniture,
  ]);
  return JSON.stringify([room, name, floor, walls, furniture, looks]);
}

/** For changes that are always a step of their own for undo. */
function stepKey(): string {
  return `variant-${performance.now()}`;
}
