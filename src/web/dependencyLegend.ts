/** Explains the colors in the 3D view and leads to the storeys where the chain goes on. */
import type { Dependencies, Relation } from "../house/dependencies.ts";
import { type House, roomIdOfDevice } from "../house/house.ts";
import type { Floor } from "../house/schema.ts";
import { UI } from "../texts/de.ts";
import { button, element } from "./dom.ts";
import { RELATION_COLORS } from "./scene/relationColors.ts";

const TEXTS = UI.dependencies;
const RELATIONS: Relation[] = ["source", "fed", "control"];

/** Storeys on which something belongs to the selection. */
export function floorsOf(house: House, { relations }: Dependencies): Floor[] {
  const roomIds = new Set([
    ...house.devices
      .filter(({ id }) => relations.has(id))
      .map((device) => roomIdOfDevice(house, device)),
    ...house.panels.filter(({ id }) => relations.has(id)).map(({ location }) => location.room),
  ]);
  return house.floors.filter((floor) => floor.rooms.some(({ id }) => roomIds.has(id)));
}

/** @returns undefined if nothing else belongs to the selection */
export function renderLegend(
  house: House,
  dependencies: Dependencies,
  shownFloor: Floor | undefined,
  showFloor: (floor: Floor) => void,
): HTMLElement | undefined {
  const present = visibleRelations(dependencies);
  const rows = RELATIONS.filter((relation) => present.has(relation)).map((relation) => {
    const dot = element("span", "dot");
    dot.style.background = RELATION_COLORS[relation];
    return element("li", "", dot, TEXTS.names[relation]);
  });
  if (rows.length === 0) return undefined;
  const others = floorsOf(house, dependencies)
    .filter((floor) => floor !== shownFloor)
    .map((floor) => button(TEXTS.alsoOn(floor.name), () => showFloor(floor)));
  return element("div", "legend", element("ul", "", ...rows), ...others);
}

/** Things inside the same panel have no link, because there is nothing to see of them. */
function visibleRelations({ links, relations }: Dependencies): ReadonlySet<string> {
  // A selected cable has no links; its two ends speak for themselves.
  return new Set(links.length > 0 ? links.map(({ relation }) => relation) : relations.values());
}
