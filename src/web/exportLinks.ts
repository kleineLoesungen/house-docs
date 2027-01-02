/** Downloads the sketches of the walls as a PDF, for the whole house or for one room. */
import type { Room } from "../house/schema.ts";
import { UI } from "../texts/de.ts";
import { element } from "./dom.ts";

const ADDRESS = "/api/v1/wall-sheets.pdf";

export function renderExportLinks(room: Room | undefined): HTMLElement {
  return element(
    "section",
    "",
    element("h3", "", UI.exportHeading),
    element(
      "div",
      "group",
      room ? downloadLink(room.name, `${ADDRESS}?room=${encodeURIComponent(room.id)}`) : undefined,
      downloadLink(UI.exportAll, ADDRESS),
    ),
  );
}

function downloadLink(label: string, address: string): HTMLAnchorElement {
  const link = element("a", "button", label);
  link.href = address;
  link.download = "";
  return link;
}
