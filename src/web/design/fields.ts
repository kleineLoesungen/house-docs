/** Labelled form fields. They report valid values only, while the user is typing. */
import { type Child, element } from "../dom.ts";

export function field(label: string, ...inputs: Child[]): HTMLLabelElement {
  return element("label", "field", element("span", "", label), ...inputs);
}

export interface NumberOptions {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  /** Report only when the user leaves the field, for changes that build the form again. */
  isReportedLate?: boolean;
  onInput: (value: number) => void;
}

export function numberInput({ value, min, max, step = 1, isReportedLate, onInput }: NumberOptions) {
  const input = element("input", "");
  input.type = "number";
  input.step = String(step);
  if (min !== undefined) input.min = String(min);
  if (max !== undefined) input.max = String(max);
  input.value = String(value);
  input.addEventListener(isReportedLate ? "change" : "input", () => {
    const { valueAsNumber } = input;
    const isTooSmall = min !== undefined && valueAsNumber < min;
    const isTooLarge = max !== undefined && valueAsNumber > max;
    if (Number.isFinite(valueAsNumber) && !isTooSmall && !isTooLarge) onInput(valueAsNumber);
  });
  return input;
}

export function textInput(value: string, maxLength: number, onInput: (value: string) => void) {
  const input = element("input", "");
  input.type = "text";
  input.maxLength = maxLength;
  input.value = value;
  input.addEventListener("input", () => onInput(input.value));
  return input;
}

/** A color picker next to its code, so that the code of a real paint can be pasted. */
export function colorInput(value: string, label: string, onInput: (color: string) => void) {
  const picker = element("input", "");
  picker.type = "color";
  picker.value = value;
  picker.ariaLabel = label;
  const code = textInput(value, 7, (text) => {
    const color = text.startsWith("#") ? text : `#${text}`;
    if (!/^#[0-9a-f]{6}$/i.test(color)) return;
    picker.value = color;
    onInput(color.toLowerCase());
  });
  code.className = "color-code";
  code.ariaLabel = `${label} (#rrggbb)`;
  picker.addEventListener("input", () => {
    code.value = picker.value;
    onInput(picker.value);
  });
  return element("span", "color", picker, code);
}

export function selectInput<T extends string>(
  options: readonly { value: T; label: string }[],
  selected: T | undefined,
  onChange: (value: T) => void,
): HTMLSelectElement {
  const select = element("select", "");
  select.append(...options.map(({ value, label }) => new Option(label, value)));
  select.value = selected ?? "";
  select.addEventListener("change", () => {
    const chosen = options[select.selectedIndex];
    if (chosen) onChange(chosen.value);
  });
  return select;
}
