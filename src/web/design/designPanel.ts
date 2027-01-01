/** Side panel for furnishing: status with undo and save, surfaces and furniture of a room. */
import { createPiece, movePiece, withFinish, withPiece } from "../../house/design.ts";
import { fromFirstCorner, wallsOf } from "../../house/geometry.ts";
import { collectOwnObjects } from "../../house/ownObjects.ts";
import type { Furniture, PlanPoint, Room, RoomDesign } from "../../house/schema.ts";
import { findStandpoint } from "../../house/walking.ts";
import { UI } from "../../texts/de.ts";
import { button, element, keepInPlace } from "../dom.ts";
import { renderBar } from "../windowBar.ts";
import { isFolderNotWritable, RequestError } from "./api.ts";
import type { DesignStore } from "./designStore.ts";
import { field, selectInput } from "./fields.ts";
import { renderFinishEditor } from "./finishEditor.ts";
import { FURNITURE_OPTIONS, pieceLabel, renderPieceEditor } from "./pieceEditor.ts";
import type { Selection } from "./selection.ts";
import { renderVariantEditor } from "./variantList.ts";

const TEXTS = UI.design;
const DUPLICATE_OFFSET_CM = 40;

export interface DesignPanelOptions {
  store: DesignStore;
  textures: string[];
  /** The user picked something in the panel. */
  onSelect: (selection: Selection | undefined) => void;
  onShowVariant: (name: string) => void;
  roomHeight(room: Room): number;
  /** Visible spot on the floor of the room, in plan coordinates, where a new piece fits. */
  spotInView: (room: Room) => PlanPoint | undefined;
}

export class DesignPanel {
  readonly node = element("aside", "design");
  readonly #status = element("p", "muted");
  readonly #undoButton = button(TEXTS.undo, () => this.#undo());
  readonly #revertButton = button(UI.variants.revert, () => this.#revert());
  readonly #saveButton = button(TEXTS.save, () => this.#save(), "primary");
  readonly #content = element("div", "stack");
  readonly #options: DesignPanelOptions;
  #textures: string[];
  #room?: Room;
  #selection?: Selection;
  /** True while a field reports a change; building the form again would take away its focus. */
  #isTyping = false;

  constructor(options: DesignPanelOptions) {
    this.#options = options;
    this.#textures = options.textures;
    this.#status.role = "status";
    this.node.append(
      renderBar(TEXTS.heading),
      // Always in reach, however long the list of furniture is.
      element(
        "div",
        "actions",
        element("div", "group", this.#undoButton, this.#revertButton, this.#saveButton),
        this.#status,
      ),
      this.#content,
    );
    options.store.onChange((design) => {
      this.#showStatus();
      this.#enableRevert();
      const isShown = design.room === this.#room?.id;
      if (isShown && !this.#isTyping) this.#render();
    });
    this.#showStatus();
  }

  show(room: Room | undefined, selection: Selection | undefined): void {
    const isNewPiece = selection?.kind === "piece" && !isSamePiece(selection, this.#selection);
    // The form of a piece opens below its button, so the button must not move away.
    const piece = selection?.kind === "piece" ? selection : this.#selection;
    const findButton = (): Element | null | undefined =>
      piece?.kind === "piece"
        ? this.#content.querySelector(`[data-piece="${piece.index}"]`)
        : undefined;
    keepInPlace(findButton, () => {
      this.#room = room;
      this.#selection = selection;
      this.#enableRevert();
      this.#render();
    });
    if (isNewPiece) findButton()?.scrollIntoView({ block: "nearest" });
  }

  #render(): void {
    const room = this.#room;
    if (!room) {
      this.#content.replaceChildren(element("p", "", TEXTS.chooseRoom));
      return;
    }
    const design = this.#options.store.get(room.id);
    this.#content.replaceChildren(
      this.#renderVariants(room),
      this.#renderSurfaces(room, design),
      this.#renderFurniture(room, design),
    );
  }

  #renderVariants(room: Room): HTMLElement {
    const { store, onShowVariant } = this.#options;
    return renderVariantEditor({
      store,
      roomId: room.id,
      onShow: onShowVariant,
      onRename: (name) => this.#whileTyping(() => store.renameShown(room.id, name)),
    });
  }

  #renderSurfaces(room: Room, design: RoomDesign): HTMLElement {
    const selection = this.#selection;
    const surface = selection?.kind === "surface" ? selection.surface : undefined;
    const options = [
      { value: "", label: TEXTS.chooseSurface },
      { value: "floor", label: TEXTS.floor },
      { value: "default", label: TEXTS.allWalls },
      ...wallsOf(room.corners).map(({ letter, length }) => ({
        value: letter,
        label: TEXTS.wall(letter, Math.round(length)),
      })),
    ];
    const select = selectInput(options, surface ?? "", (value) =>
      this.#options.onSelect(value ? { kind: "surface", surface: value } : undefined),
    );
    return element(
      "section",
      "stack",
      field(TEXTS.surface, select),
      surface === undefined ? undefined : this.#renderFinish(design, surface),
    );
  }

  #renderFinish(design: RoomDesign, surface: string): HTMLElement {
    const { store } = this.#options;
    const isSingleWall = surface !== "floor" && surface !== "default";
    return renderFinishEditor({
      finish: surface === "floor" ? design.floor : design.walls[surface],
      noneLabel: isSingleWall ? TEXTS.likeOtherWalls : TEXTS.noFinish,
      textures: this.#textures,
      onInput: (finish) =>
        this.#whileTyping(() =>
          store.change(withFinish(store.get(design.room), surface, finish), `finish-${surface}`),
        ),
      onRestructure: (finish) =>
        store.change(withFinish(store.get(design.room), surface, finish), uniqueKey()),
      onUploaded: (file) => this.#rememberTexture(file),
    });
  }

  #rememberTexture(file: string): void {
    this.#textures = [...this.#textures, file];
  }

  #renderFurniture(room: Room, design: RoomDesign): HTMLElement {
    const selection = this.#selection;
    const selectedIndex = selection?.kind === "piece" ? selection.index : undefined;
    const pieces = design.furniture.flatMap((piece, index) => {
      const node = button(pieceLabel(piece), () =>
        this.#options.onSelect(index === selectedIndex ? undefined : { kind: "piece", index }),
      );
      node.dataset.piece = String(index);
      node.ariaPressed = String(index === selectedIndex);
      return index === selectedIndex ? [node, this.#renderPiece(room, piece, index)] : [node];
    });
    const newPieces = [
      ...FURNITURE_OPTIONS.map(({ value, label }) => ({
        label,
        piece: createPiece(value, [0, 0], this.#options.roomHeight(room)),
      })),
      ...collectOwnObjects(this.#options.store.all()).map((piece) => ({
        label: TEXTS.ownObject(pieceLabel(piece)),
        piece: { ...piece, rotation: 0, locked: false },
      })),
    ];
    const options = newPieces.map(({ label }, index) => ({ value: String(index), label }));
    const add = selectInput([{ value: "", label: TEXTS.addPiece }, ...options], "", (value) => {
      const chosen = value === "" ? undefined : newPieces[Number(value)];
      if (chosen) this.#addPiece(room, chosen.piece);
    });
    return element(
      "section",
      "stack",
      field(TEXTS.furniture, add),
      element("div", "list", ...pieces),
    );
  }

  #renderPiece(room: Room, piece: Furniture, index: number): HTMLElement {
    const { store } = this.#options;
    return renderPieceEditor({
      piece,
      textures: this.#textures,
      onUploaded: (file) => this.#rememberTexture(file),
      onChange: (changed, fieldName, isFormOutdated) => {
        const save = (): void =>
          store.change(
            withPiece(store.get(room.id), index, changed),
            `${room.id}-${index}-${fieldName}`,
          );
        if (isFormOutdated) save();
        else this.#whileTyping(save);
      },
      onDuplicate: () => {
        const current = store.get(room.id).furniture[index];
        if (current) this.#insert(room, { ...current, locked: false }, DUPLICATE_OFFSET_CM);
      },
      onRemove: () => {
        const design = store.get(room.id);
        this.#options.onSelect(undefined);
        store.change({ ...design, furniture: design.furniture.toSpliced(index, 1) }, uniqueKey());
      },
    });
  }

  #addPiece(room: Room, piece: Furniture): void {
    const spot = this.#options.spotInView(room) ?? findStandpoint(room, []).position;
    const [originX, originY] = fromFirstCorner(room, [0, 0]);
    this.#insert(room, { ...piece, position: [spot[0] - originX, spot[1] - originY] }, 0);
  }

  #insert(room: Room, piece: Furniture, offset: number): void {
    const { store, onSelect } = this.#options;
    const design = store.get(room.id);
    const [x, y] = piece.position;
    const placed = movePiece(room, piece, [x + offset, y]) ?? piece;
    store.change({ ...design, furniture: [...design.furniture, placed] }, uniqueKey());
    onSelect({ kind: "piece", index: design.furniture.length });
  }

  #whileTyping(change: () => void): void {
    this.#isTyping = true;
    try {
      change();
    } finally {
      this.#isTyping = false;
    }
  }

  #enableRevert(): void {
    const isChanged = this.#room !== undefined && this.#options.store.isShownChanged(this.#room.id);
    this.#revertButton.disabled = !isChanged;
  }

  #revert(): void {
    if (!this.#room) return;
    this.#options.store.revertShown(this.#room.id);
    this.#dropMissingSelection();
  }

  #undo(): void {
    this.#options.store.undo();
    this.#dropMissingSelection();
  }

  #dropMissingSelection(): void {
    const { store, onSelect } = this.#options;
    // The undone step may have added the selected piece.
    const selection = this.#selection;
    if (!this.#room || selection?.kind !== "piece") return;
    const isGone = store.get(this.#room.id).furniture[selection.index] === undefined;
    if (isGone) onSelect(undefined);
  }

  async #save(): Promise<void> {
    this.#saveButton.disabled = true;
    try {
      await this.#options.store.save();
      this.#showStatus();
    } catch (cause) {
      console.error("Saving the design failed", cause);
      this.#showStatus();
      this.#status.textContent = saveErrorText(cause);
    }
  }

  #showStatus(): void {
    const { hasUnsavedChanges, canUndo } = this.#options.store;
    this.#undoButton.disabled = !canUndo;
    this.#saveButton.disabled = !hasUnsavedChanges;
    this.#status.textContent = hasUnsavedChanges ? TEXTS.unsaved : TEXTS.saved;
  }
}

function isSamePiece(a: Selection, b: Selection | undefined): boolean {
  return a.kind === "piece" && b?.kind === "piece" && a.index === b.index;
}

function saveErrorText(cause: unknown): string {
  if (isFolderNotWritable(cause)) return TEXTS.saveNotWritable;
  const isOutdated = cause instanceof RequestError && cause.status === 412;
  return isOutdated ? TEXTS.saveOutdated : TEXTS.saveFailed;
}

/** For changes that are always a step of their own for undo. */
function uniqueKey(): string {
  return `step-${performance.now()}`;
}
