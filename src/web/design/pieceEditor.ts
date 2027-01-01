/** Form for one piece of furniture. */
import { resizeOwnObject, withParts } from "../../house/ownObjects.ts";
import type { Furniture, FurnitureType, ObjectPart } from "../../house/schema.ts";
import { UI } from "../../texts/de.ts";
import { button, element } from "../dom.ts";
import { ownPartsOf } from "../scene/furniture.ts";
import { renderDrywallEditor } from "./drywallEditor.ts";
import { colorInput, field, numberInput, selectInput, textInput } from "./fields.ts";
import { renderPartsEditor } from "./partsEditor.ts";

const TEXTS = UI.design;
const DEFAULT_COLOR = "#b9aa94";
const MAX_NAME_LENGTH = 100;
const TURN_DEGREES = 15;

export interface PieceEditorOptions {
  piece: Furniture;
  /** @param isFormOutdated the form shows values that this change made wrong */
  onChange: (piece: Furniture, field: string, isFormOutdated: boolean) => void;
  textures: string[];
  /** A new image for a drywall is on the server. */
  onUploaded: (file: string) => void;
  onDuplicate: () => void;
  onRemove: () => void;
}

export function pieceLabel(piece: Furniture): string {
  return piece.name || UI.furnitureNames[piece.type];
}

// Taken from the texts, because importing the schema would bring all of zod into the page.
export const FURNITURE_OPTIONS = Object.entries(UI.furnitureNames)
  .map(([value, label]) => ({ value: value as FurnitureType, label }))
  .toSorted((a, b) => a.label.localeCompare(b.label, "de"));

export function renderPieceEditor(options: PieceEditorOptions): HTMLElement {
  // Fields report one after the other while the form stays, so the latest state is kept here.
  let current = options.piece;
  const replace = (piece: Furniture, name: string, isFormOutdated: boolean): void => {
    current = piece;
    options.onChange(piece, name, isFormOutdated);
  };
  const change = (changes: Partial<Furniture>, name: string, isFormOutdated = false): void =>
    replace({ ...current, ...changes }, name, isFormOutdated);
  const changeType = (type: FurnitureType): void => {
    const changed =
      type === "custom"
        ? withParts(current, ownPartsOf(current))
        : { ...current, type, parts: undefined };
    // Only a drywall has sides with a finish of their own.
    replace({ ...changed, front: undefined, back: undefined }, "type", true);
  };
  const turn = (degrees: number): void =>
    change({ rotation: (current.rotation + degrees + 360) % 360 }, "rotation", true);

  const { piece } = options;
  const size = (index: 0 | 1 | 2) =>
    numberInput({
      value: piece.size[index],
      min: 1,
      isReportedLate: piece.parts !== undefined,
      onInput: (value) => {
        const next: Furniture["size"] = [...current.size];
        next[index] = value;
        // The fields of all parts show other numbers afterwards.
        if (current.parts) replace(resizeOwnObject(current, next), `size-${index}`, true);
        else change({ size: next }, `size-${index}`);
      },
    });
  const sizeInputs = [size(0), size(1), size(2)] as const;
  const changeParts = (parts: ObjectPart[], name: string, isFormOutdated: boolean): void => {
    replace(withParts(current, parts), name, isFormOutdated);
    sizeInputs.forEach((input, index) => {
      input.value = String(current.size[index]);
    });
  };
  const position = (index: 0 | 1) => {
    const input = numberInput({
      value: piece.position[index],
      step: 0.5,
      onInput: (value) => {
        const next: Furniture["position"] = [...current.position];
        next[index] = value;
        change({ position: next }, `position-${index}`);
      },
    });
    input.disabled = piece.locked;
    return input;
  };
  const rotation = numberInput({
    value: piece.rotation,
    min: -360,
    max: 360,
    onInput: (value) => change({ rotation: value }, "rotation"),
  });
  const lift = numberInput({
    value: piece.lift,
    min: 0,
    onInput: (value) => change({ lift: value }, "lift"),
  });
  const locked = element("input", "");
  locked.type = "checkbox";
  locked.checked = piece.locked;
  locked.addEventListener("change", () => change({ locked: locked.checked }, "locked", true));

  const renderColorAndAdapt = (): HTMLElement =>
    element(
      "div",
      "stack",
      field(
        TEXTS.color,
        colorInput(piece.color ?? DEFAULT_COLOR, TEXTS.color, (color) =>
          change({ color }, "color"),
        ),
      ),
      piece.type === "drywall"
        ? renderDrywallEditor({
            current: () => current,
            textures: options.textures,
            onChange: replace,
            onUploaded: options.onUploaded,
          })
        : button(TEXTS.adapt, () => changeType("custom")),
    );

  return element(
    "div",
    "stack",
    field(TEXTS.type, selectInput(FURNITURE_OPTIONS, piece.type, changeType)),
    field(
      TEXTS.name,
      textInput(piece.name ?? "", MAX_NAME_LENGTH, (name) =>
        change({ name: name || undefined }, "name"),
      ),
    ),
    element(
      "div",
      "fields",
      field(TEXTS.width, sizeInputs[0]),
      field(TEXTS.depth, sizeInputs[1]),
      field(TEXTS.height, sizeInputs[2]),
      field(TEXTS.right, position(0)),
      field(TEXTS.down, position(1)),
      field(TEXTS.lift, lift),
    ),
    field(TEXTS.rotation, rotation),
    element(
      "div",
      "group",
      button(TEXTS.turnLeft, () => turn(-TURN_DEGREES)),
      button(TEXTS.turnRight, () => turn(TURN_DEGREES)),
      button(TEXTS.quarterTurn, () => turn(90)),
    ),
    piece.parts
      ? renderPartsEditor({ parts: piece.parts, onChange: changeParts })
      : renderColorAndAdapt(),
    element("label", "check", locked, TEXTS.locked),
    element(
      "div",
      "group",
      button(TEXTS.duplicate, options.onDuplicate),
      button(TEXTS.remove, options.onRemove, "danger"),
    ),
  );
}
