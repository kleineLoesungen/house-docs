/** Form for both sides of a drywall: finish and planned sockets. */
import {
  nextSocket,
  type PlannedSocket,
  SIDE_NAMES,
  type SideName,
  sideOf,
  withSide,
} from "../../house/drywall.ts";
import type { DrywallSide, Furniture } from "../../house/schema.ts";
import { UI } from "../../texts/de.ts";
import { button, element } from "../dom.ts";
import { field, numberInput } from "./fields.ts";
import { renderFinishEditor } from "./finishEditor.ts";

const TEXTS = UI.design;
const MAX_SOCKETS = 20;

export interface DrywallEditorOptions {
  /** The latest state, because fields report one after the other while the form stays. */
  current: () => Furniture;
  textures: string[];
  /** @param isFormOutdated the form shows other fields than are needed now */
  onChange: (piece: Furniture, field: string, isFormOutdated: boolean) => void;
  onUploaded: (file: string) => void;
}

export function renderDrywallEditor(options: DrywallEditorOptions): HTMLElement {
  return element("div", "stack", ...SIDE_NAMES.map((name) => renderSide(name, options)));
}

function renderSide(name: SideName, options: DrywallEditorOptions): HTMLElement {
  const { current, textures, onUploaded } = options;
  const change = (changes: Partial<DrywallSide>, fieldName: string, isFormOutdated: boolean) => {
    const side = { ...sideOf(current(), name), ...changes };
    options.onChange(withSide(current(), name, side), `${name}-${fieldName}`, isFormOutdated);
  };
  return element(
    "fieldset",
    "part",
    element("legend", "", TEXTS.sides[name]),
    renderFinishEditor({
      finish: sideOf(current(), name).finish,
      noneLabel: TEXTS.likeDrywall,
      textures,
      onInput: (finish) => change({ finish }, "finish", false),
      onRestructure: (finish) => change({ finish }, "finish", true),
      onUploaded,
    }),
    renderSockets(name, current, (sockets, fieldName, isFormOutdated) =>
      change({ sockets }, fieldName, isFormOutdated),
    ),
  );
}

function renderSockets(
  name: SideName,
  current: () => Furniture,
  onChange: (sockets: PlannedSocket[], field: string, isFormOutdated: boolean) => void,
): HTMLElement {
  const sockets = (): PlannedSocket[] => sideOf(current(), name).sockets;
  const rows = sockets().map((socket, index) => {
    const input = (key: keyof PlannedSocket, max: number) =>
      numberInput({
        value: socket[key],
        min: 0,
        max,
        step: 0.5,
        onInput: (value) => {
          const changed = sockets().map((other, position) =>
            position === index ? { ...other, [key]: value } : other,
          );
          onChange(changed, `socket-${index}-${key}`, false);
        },
      });
    const remove = button("×", () => onChange(sockets().toSpliced(index, 1), "sockets", true));
    remove.ariaLabel = TEXTS.removeSocket(index + 1);
    remove.title = remove.ariaLabel;
    const [width, , height] = current().size;
    return element(
      "div",
      "socket",
      field(TEXTS.fromLeft, input("offset", width)),
      field(TEXTS.height, input("height", height)),
      remove,
    );
  });
  const add = button(TEXTS.addSocket, () =>
    onChange([...sockets(), nextSocket(current(), name)], "sockets", true),
  );
  add.disabled = rows.length >= MAX_SOCKETS;
  const hint = rows.length > 0 ? element("p", "muted", TEXTS.socketHint) : undefined;
  return element("div", "stack", ...rows, hint, add);
}
