/** Room designs while they are being edited: unsaved changes, undo and saving. */
import { emptyDesign } from "../../house/design.ts";
import type { RoomDesign } from "../../house/schema.ts";

/** Revision of a room that has no design file yet, see openapi.yaml. */
const NO_REVISION = "new";
const MAX_UNDO_STEPS = 100;

/** Writes one design and returns its new revision. */
export type SaveDesign = (design: RoomDesign, revision: string) => Promise<string>;

interface UndoStep {
  /** Changes with the same key, such as typing in one field, are undone together. */
  key: string;
  previous: RoomDesign;
}

export class DesignStore {
  readonly #designs: Map<string, RoomDesign>;
  readonly #saved: Map<string, RoomDesign>;
  readonly #revisions: Map<string, string>;
  readonly #saveDesign: SaveDesign;
  readonly #listeners: ((design: RoomDesign) => void)[] = [];
  #undoSteps: UndoStep[] = [];

  constructor(designs: RoomDesign[], revisions: Record<string, string>, saveDesign: SaveDesign) {
    this.#designs = new Map(designs.map((design) => [design.room, design]));
    this.#saved = new Map(this.#designs);
    this.#revisions = new Map(Object.entries(revisions));
    this.#saveDesign = saveDesign;
  }

  get(roomId: string): RoomDesign {
    return this.#designs.get(roomId) ?? emptyDesign(roomId);
  }

  all(): RoomDesign[] {
    return [...this.#designs.values()];
  }

  get hasUnsavedChanges(): boolean {
    return this.#unsavedDesigns().length > 0;
  }

  get canUndo(): boolean {
    return this.#undoSteps.length > 0;
  }

  /** @param listener called with the new design after every change, also after undo */
  onChange(listener: (design: RoomDesign) => void): void {
    this.#listeners.push(listener);
  }

  /** @param key consecutive changes with the same key count as one step for undo */
  change(design: RoomDesign, key: string): void {
    if (this.#undoSteps.at(-1)?.key !== key) {
      this.#undoSteps = [
        ...this.#undoSteps.slice(1 - MAX_UNDO_STEPS),
        { key, previous: this.get(design.room) },
      ];
    }
    this.#set(design);
  }

  /** Returns the room in which something was undone. */
  undo(): string | undefined {
    const step = this.#undoSteps.pop();
    if (!step) return undefined;
    this.#set(step.previous);
    return step.previous.room;
  }

  /**
   * Saves all changed rooms. Stops at the first failure; rooms saved before it stay saved.
   * @throws whatever the save function throws
   */
  async save(): Promise<void> {
    for (const design of this.#unsavedDesigns()) {
      const revision = this.#revisions.get(design.room) ?? NO_REVISION;
      this.#revisions.set(design.room, await this.#saveDesign(design, revision));
      this.#saved.set(design.room, design);
    }
  }

  #unsavedDesigns(): RoomDesign[] {
    return [...this.#designs.values()].filter((design) => {
      const saved = this.#saved.get(design.room) ?? emptyDesign(design.room);
      return JSON.stringify(design) !== JSON.stringify(saved);
    });
  }

  #set(design: RoomDesign): void {
    this.#designs.set(design.room, design);
    for (const listener of this.#listeners) listener(design);
  }
}
