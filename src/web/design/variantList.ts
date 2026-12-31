/** Buttons to switch between the variants of a room, and the form to manage them. */
import { UI } from "../../texts/de.ts";
import { button, element } from "../dom.ts";
import type { DesignStore } from "./designStore.ts";
import { field, textInput } from "./fields.ts";

const TEXTS = UI.variants;
const MAX_NAME_LENGTH = 60;
const MAX_VARIANTS = 20;

/** @returns undefined if there is nothing to choose from */
export function renderVariantButtons(
  store: DesignStore,
  roomId: string,
  onShow: (name: string) => void,
): HTMLElement | undefined {
  const variants = store.variants(roomId);
  if (variants.length < 2) return undefined;
  const buttons = variants.map(({ name, isActive, isShown }) => {
    const node = button(isActive ? TEXTS.active(name) : name, () => onShow(name));
    node.ariaPressed = String(isShown);
    return node;
  });
  return element("div", "group", ...buttons);
}

export interface VariantEditorOptions {
  store: DesignStore;
  roomId: string;
  onShow: (name: string) => void;
  /** The form stays as it is while a name is typed. */
  onRename: (name: string) => void;
}

export function renderVariantEditor(options: VariantEditorOptions): HTMLElement {
  const { store, roomId, onShow, onRename } = options;
  const variants = store.variants(roomId);
  const shown = variants.find(({ isShown }) => isShown);
  const isIdea = shown !== undefined && !shown.isActive;
  const add = button(TEXTS.add, () => store.addVariant(roomId));
  add.disabled = variants.length > MAX_VARIANTS;
  return element(
    "section",
    "stack",
    element("h3", "", TEXTS.heading),
    renderVariantButtons(store, roomId, onShow),
    variants.length > 1
      ? field(TEXTS.name, textInput(shown?.name ?? "", MAX_NAME_LENGTH, onRename))
      : undefined,
    element(
      "div",
      "group",
      add,
      isIdea ? button(TEXTS.activate, () => store.activateShown(roomId)) : undefined,
      isIdea ? button(TEXTS.remove, () => store.removeShown(roomId), "danger") : undefined,
    ),
    element("p", "muted", isIdea ? TEXTS.ideaHint : TEXTS.addHint),
  );
}
