/** Form for the parts of an own object. */
import { createPart } from "../../house/ownObjects.ts";
import type { ObjectPart } from "../../house/schema.ts";
import { UI } from "../../texts/de.ts";
import { button, element } from "../dom.ts";
import { colorInput, field, numberInput, selectInput } from "./fields.ts";

const TEXTS = UI.design;
const MAX_PARTS = 60;
const MIN_SIZE_CM = 0.1;

export interface PartsEditorOptions {
  parts: ObjectPart[];
  /** @param isFormOutdated the form shows other parts than there are now */
  onChange: (parts: ObjectPart[], field: string, isFormOutdated: boolean) => void;
}

export function renderPartsEditor({ parts, onChange }: PartsEditorOptions): HTMLElement {
  // Fields report one after the other while the form stays, so the latest state is kept here.
  let current = parts;
  const changePart = (index: number, changes: Partial<ObjectPart>, name: string): void => {
    current = current.map((part, position) =>
      position === index ? { ...part, ...changes } : part,
    );
    onChange(current, `part-${index}-${name}`, false);
  };
  const add = (part: ObjectPart): void => onChange([...current, part], "parts-added", true);

  const forms = parts.map((part, index) =>
    renderPart(part, index, {
      onChange: (changes, name) => changePart(index, changes, name),
      onDuplicate: () => add(current[index] ?? part),
      onRemove:
        parts.length > 1
          ? () => onChange(current.toSpliced(index, 1), "parts-removed", true)
          : undefined,
    }),
  );
  const addButton = button(TEXTS.addPart, () => add(createPart()));
  addButton.disabled = parts.length >= MAX_PARTS;
  return element(
    "div",
    "stack",
    element("h3", "", TEXTS.parts),
    element("p", "muted", TEXTS.partsHint),
    ...forms,
    addButton,
  );
}

interface PartActions {
  onChange: (changes: Partial<ObjectPart>, field: string) => void;
  onDuplicate: () => void;
  /** Missing for the last part, because an object needs at least one. */
  onRemove: (() => void) | undefined;
}

function renderPart(part: ObjectPart, index: number, actions: PartActions): HTMLElement {
  let { position, size } = part;
  const positionInput = (axis: 0 | 1 | 2) =>
    numberInput({
      value: position[axis],
      min: 0,
      step: 0.5,
      onInput: (value) => {
        position = withValue(position, axis, value);
        actions.onChange({ position }, `position-${axis}`);
      },
    });
  const sizeInput = (axis: 0 | 1 | 2) =>
    numberInput({
      value: size[axis],
      min: MIN_SIZE_CM,
      step: 0.5,
      onInput: (value) => {
        size = withValue(size, axis, value);
        actions.onChange({ size }, `size-${axis}`);
      },
    });
  const shape = selectInput(
    [
      { value: "box", label: TEXTS.box },
      { value: "cylinder", label: TEXTS.cylinder },
    ],
    part.shape,
    (value) => actions.onChange({ shape: value }, "shape"),
  );
  const color = colorInput(part.color, TEXTS.partColor(index + 1), (value) =>
    actions.onChange({ color: value }, "color"),
  );
  return element(
    "fieldset",
    "part",
    element("legend", "", TEXTS.part(index + 1)),
    element(
      "div",
      "fields",
      field(TEXTS.width, sizeInput(0)),
      field(TEXTS.depth, sizeInput(1)),
      field(TEXTS.height, sizeInput(2)),
      field(TEXTS.fromLeft, positionInput(0)),
      field(TEXTS.fromBack, positionInput(1)),
      field(TEXTS.fromBelow, positionInput(2)),
    ),
    shape,
    color,
    element(
      "div",
      "group",
      button(TEXTS.duplicate, actions.onDuplicate),
      actions.onRemove && button(TEXTS.remove, actions.onRemove, "danger"),
    ),
  );
}

function withValue(values: ObjectPart["size"], axis: 0 | 1 | 2, value: number): ObjectPart["size"] {
  const next: ObjectPart["size"] = [...values];
  next[axis] = value;
  return next;
}
