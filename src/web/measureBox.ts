/** Box over the 3D view that lists the dimensions of what was clicked. */
import type { Measurement } from "../house/measure.ts";
import { UI } from "../texts/de.ts";
import { element } from "./dom.ts";
import { dimensionText, lengthText } from "./measureTexts.ts";
import { renderBar } from "./windowBar.ts";

const TEXTS = UI.measure;

export function renderMeasureBox(
  title: string,
  { dimensions, area, isEstimate, isHeightUnknown }: Measurement,
  onClose: () => void,
): HTMLElement {
  const rows = dimensions.flatMap((dimension) => [
    element("dt", "", dimensionText(dimension)),
    element("dd", "", lengthText(dimension.centimetres, isEstimate)),
  ]);
  if (area !== undefined) {
    const number = area.toLocaleString("de-DE", { maximumFractionDigits: 2 });
    rows.push(element("dt", "", TEXTS.area), element("dd", "", `${number} m²`));
  }
  return element(
    "section",
    "measure",
    renderBar(title, onClose),
    element("dl", "facts", ...rows),
    isHeightUnknown ? element("p", "muted", TEXTS.heightUnknown) : undefined,
    isEstimate ? element("p", "muted", TEXTS.estimate) : undefined,
  );
}
