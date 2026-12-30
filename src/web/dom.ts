/** Small helpers to build the page. Text is always set as text, never parsed as HTML. */

export type Child = Node | string | undefined;

export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children.filter((child) => child !== undefined));
  return node;
}

export function button(
  label: Child | Child[],
  onClick: () => void,
  className = "",
): HTMLButtonElement {
  const children = Array.isArray(label) ? label : [label];
  const node = element("button", className, ...children);
  node.type = "button";
  node.addEventListener("click", onClick);
  return node;
}

export interface Choice<T> {
  value: T;
  label: string;
}

/** Buttons of which one is active. Returns the row and a function that changes the active one. */
export function choiceButtons<T>(choices: Choice<T>[], onChoose: (value: T) => void) {
  const buttons = choices.map(({ value, label }) => ({
    value,
    node: button(label, () => onChoose(value)),
  }));
  const setActive = (active: T | undefined): void => {
    for (const { value, node } of buttons) node.ariaPressed = String(value === active);
  };
  return { node: element("div", "group", ...buttons.map(({ node }) => node)), setActive };
}
