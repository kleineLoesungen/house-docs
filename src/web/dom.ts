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

/**
 * Runs a change and scrolls so that an element stays where it was on the screen. Browsers differ in
 * how well they do this themselves.
 * @param find looks the element up, because the change may have built it again
 */
export function keepInPlace(find: () => Element | null | undefined, change: () => void): void {
  const before = find()?.getBoundingClientRect().top;
  change();
  const found = find();
  if (!found || before === undefined) return;
  const moved = found.getBoundingClientRect().top - before;
  const scroller = moved === 0 ? undefined : findScroller(found);
  if (scroller) scroller.scrollTop += moved;
}

function findScroller(node: Element): Element | undefined {
  for (let parent = node.parentElement; parent; parent = parent.parentElement) {
    const canScroll = /auto|scroll/.test(getComputedStyle(parent).overflowY);
    if (canScroll && parent.scrollHeight > parent.clientHeight) return parent;
  }
  return undefined;
}

/** Marks the buttons that belong to the selected thing, without building them again. */
export function markSelected(host: Element, id: string | undefined): void {
  for (const node of host.querySelectorAll<HTMLElement>("button[data-id]")) {
    node.ariaPressed = String(node.dataset.id === id);
  }
}
