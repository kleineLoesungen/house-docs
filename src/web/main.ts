/** Entry point of the page: load the house, then show one of three views next to the details. */
import type { Issue } from "../house/check.ts";
import type { House } from "../house/house.ts";
import { fedBy, indexDevices, parseReference, traceToSupply } from "../house/power.ts";
import { findRoomItem } from "../house/roomItems.ts";
import { UI } from "../texts/de.ts";
import { choiceButtons, element } from "./dom.ts";
import { renderDetails } from "./panels/details.ts";
import { renderElectrical } from "./panels/electrical.ts";
import { renderIssues } from "./panels/issues.ts";
import { renderSearch } from "./panels/search.ts";
import { createRoomsView, type DesignData } from "./roomsView.ts";
import type { Highlight } from "./scene/electrical.ts";
import type { SearchEntry } from "./searchIndex.ts";

type ViewName = keyof typeof UI.views;

const VIEW_NAMES: ViewName[] = ["rooms", "electrical", "issues"];

const app = document.querySelector<HTMLElement>("#app");
if (!app) throw new Error("Element #app is missing in index.html");
await start(app);

async function start(host: HTMLElement): Promise<void> {
  host.replaceChildren(element("p", "message", UI.loading));
  try {
    const { house, issues, ...designData } = await fetchHouse();
    if (house) showHouse(host, house, issues, designData);
    else showBrokenFiles(host, issues);
  } catch (cause) {
    console.error("Loading the house failed", cause);
    host.replaceChildren(element("p", "message", UI.loadFailed));
  }
}

/** The answer comes from our own server, which has already checked it against the schema. */
async function fetchHouse(): Promise<{ house?: House; issues: Issue[] } & DesignData> {
  const response = await fetch("/api/v1/house");
  if (!response.ok) throw new Error(`Server answered ${response.status}`);
  return response.json();
}

function showBrokenFiles(host: HTMLElement, issues: Issue[]): void {
  const list = renderIssues(
    issues,
    () => false,
    () => undefined,
  );
  host.replaceChildren(element("div", "", element("p", "message", UI.noHouse), list));
}

function showHouse(host: HTMLElement, house: House, issues: Issue[], designData: DesignData): void {
  document.title = house.name;
  let selectedId: string | undefined;
  let activeView: ViewName = "rooms";

  const roomsView = createRoomsView(house, designData, select);
  const view = element("main", "view");
  const body = element("div", "body", view);
  const tabs = choiceButtons(
    VIEW_NAMES.map((value) => ({ value, label: viewLabel(value, issues) })),
    showView,
  );
  const heading = element("h1", "", house.name);
  host.replaceChildren(
    element("header", "top", heading, tabs.node, renderSearch(house, goTo)),
    body,
  );
  showView("rooms");

  function select(id: string | undefined): void {
    selectedId = id;
    roomsView.showSelected(id, highlightsFor(house, id));
    showDetails();
    // The panel drawing marks the selected module, so it has to be drawn again.
    if (activeView === "electrical") showView("electrical");
  }

  function showView(name: ViewName): void {
    activeView = name;
    tabs.setActive(name);
    const isSelectable = (id: string): boolean =>
      [...house.devices, ...house.panels, ...house.cables].some((item) => item.id === id);
    const content = {
      rooms: () => roomsView.node,
      electrical: () => renderElectrical(house, selectedId, select),
      issues: () => renderIssues(issues, isSelectable, select),
    }[name]();
    const scrollTop = view.scrollTop;
    view.replaceChildren(content);
    view.scrollTop = scrollTop;
  }

  function showDetails(): void {
    const details =
      selectedId === undefined
        ? undefined
        : renderDetails(house, selectedId, {
            select,
            close: () => select(undefined),
            showInRoom,
          });
    body.classList.toggle("has-details", details !== undefined);
    body.replaceChildren(view, ...(details ? [details] : []));
  }

  function goTo({ kind, id }: SearchEntry): void {
    if (kind === "room") {
      select(undefined);
      showView("rooms");
      roomsView.enterRoom(id);
      return;
    }
    select(id);
    if (findRoomItem(house, id)) showInRoom(id);
    else showInPanel();
  }

  function showInRoom(id: string): void {
    // Something inside a cabinet has no place of its own in the room; the cabinet stands in for it.
    const location = house.devices.find((device) => device.id === id)?.location;
    showView("rooms");
    roomsView.faceItem(location && "panel" in location ? location.panel : id);
  }

  function showInPanel(): void {
    showView("electrical");
    view.querySelector(".is-selected")?.scrollIntoView({ block: "center" });
  }
}

function viewLabel(name: ViewName, issues: Issue[]): string {
  const label = UI.views[name];
  return name === "issues" && issues.length > 0 ? `${label} (${issues.length})` : label;
}

/** Marks the selection, its way to the supply, everything it feeds, and the cables between them. */
function highlightsFor(house: House, id: string | undefined): ReadonlyMap<string, Highlight> {
  const highlights = new Map<string, Highlight>();
  if (id === undefined) return highlights;

  const device = house.devices.find((candidate) => candidate.id === id);
  if (device) {
    const upstream = traceToSupply(indexDevices(house.devices), device).steps;
    const related = [...upstream.map((step) => step.device), ...fedBy(house.devices, id)];
    const relatedIds = new Set(related.map((item) => item.id));
    for (const { id: relatedId, location } of related) {
      highlights.set(relatedId, "related");
      // Devices inside a panel have no marker of their own; the panel stands in for them.
      if (location && "panel" in location) highlights.set(location.panel, "related");
    }
    for (const cable of house.cables) {
      const ends = [cable.from, cable.to].map((reference) => parseReference(reference).id);
      if (ends.every((end) => relatedIds.has(end))) highlights.set(cable.id, "related");
    }
  }
  highlights.set(id, "selected");
  return highlights;
}
