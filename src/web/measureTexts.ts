/** Dimensions as text, for the labels in the 3D view and for the list next to it. */
import type { Dimension } from "../house/measure.ts";
import { UI } from "../texts/de.ts";

const TEXTS = UI.measure;

/** Estimated positions get no decimals, which would pretend to be exact. */
export function lengthText(centimetres: number, isEstimate: boolean): string {
  const maximumFractionDigits = isEstimate ? 0 : 1;
  const number = centimetres.toLocaleString("de-DE", { maximumFractionDigits });
  return isEstimate ? TEXTS.about(`${number} cm`) : `${number} cm`;
}

export function dimensionText({ name, opening, wall }: Dimension): string {
  const openingName = opening ? TEXTS.openings[opening] : "";
  switch (name) {
    case "toWall":
      return TEXTS.toWall(wall ?? "");
    case "toOpening":
      return TEXTS.toOpening(openingName);
    case "toOpeningAbove":
      return TEXTS.toOpeningAbove(openingName);
    case "openingWidth":
      return TEXTS.openingWidth(openingName);
    case "openingHeight":
      return TEXTS.openingHeight(openingName);
    case "openingSill":
      return TEXTS.openingSill(openingName);
    default:
      return TEXTS.names[name];
  }
}
