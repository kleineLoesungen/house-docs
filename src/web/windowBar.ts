/** Title bar of a window. It stays in place while the content scrolls. */
import { UI } from "../texts/de.ts";
import { button, type Child, element } from "./dom.ts";

export function renderBar(title: Child, onClose?: () => void): HTMLElement {
  return element(
    "header",
    "bar",
    element("h2", "", title),
    onClose ? renderCloseButton(onClose) : undefined,
  );
}

function renderCloseButton(onClose: () => void): HTMLButtonElement {
  const node = button("×", onClose, "close");
  node.ariaLabel = UI.close;
  node.title = UI.close;
  return node;
}
