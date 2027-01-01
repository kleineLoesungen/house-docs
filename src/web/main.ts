/** Entry point of the page: load the house, then show one of three views next to the details. */
import type { Issue } from "../house/check.ts";
import { findRoom, type House } from "../house/house.ts";
import { fedBy, indexDevices, parseReference, traceToSupply } from "../house/power.ts";
import { findRoomItem } from "../house/roomItems.ts";
import { UI } from "../texts/de.ts";
import { choiceButtons, element, keepInPlace, markSelected } from "./dom.ts";
import { createElectricalView } from "./electricalView.ts";
import { titleOf } from "./names.ts";
import { renderDetails } from "./panels/details.ts";
import { renderIssues } from "./panels/issues.ts";
import { renderSearch } from "./panels/search.ts";
import { formatPlace, parsePlace } from "./place.ts";
import { createRoomsView, type DesignData } from "./roomsView.ts";
import type { Highlight } from "./scene/electrical.ts";
import type { SearchEntry } from "./searchIndex.ts";

type ViewName = keyof typeof UI.views;

const VIEW_NAMES: ViewName[] = ["rooms", "electrical", "issues"];

/** Button of the selected thing in the electrical view and in the results of the checks. */
const SELECTED =
  '.branch [data-id][aria-pressed="true"], .module[aria-pressed="true"], .issue [aria-pressed="true"]';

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
    () => undefined,
    () => undefined,
  );
  host.replaceChildren(element("div", "", element("p", "message", UI.noHouse), list));
}

function showHouse(host: HTMLElement, house: House, issues: Issue[], designData: DesignData): void {
  document.title = house.name;
  let selectedId: string | undefined;
  let detailsNode: HTMLElement | undefined;
  let shownView: ViewName = "rooms";
  /** Each view is found again where it was left. */
  const scrollTops = new Map<ViewName, number>();
  /** Last thing clicked in the view. It stays under the finger when the details take up space. */
  let lastClicked: Element | undefined;
  let isAddressOutdated = false;
  /** True while the address decides what is shown, so that this does not become a new step. */
  let isRestoring = false;

  const roomsView = createRoomsView(house, designData, select, updateAddress);
  const electricalView = createElectricalView(house, open);
  const issuesView = renderIssues(issues, (id) => titleOf(house, id), open);
  const view = element("main", "view");
  view.addEventListener(
    "click",
    ({ target }) => {
      const clicked = target instanceof Element ? target.closest("button") : null;
      if (clicked) lastClicked = clicked;
    },
    { capture: true },
  );
  const body = element("div", "body", view);
  const tabs = choiceButtons(
    VIEW_NAMES.map((value) => ({ value, label: viewLabel(value, issues) })),
    showView,
  );
  const heading = element("h1", "", house.name);
  host.replaceChildren(
    element("header", "top", heading, tabs.node, renderSearch(house, openFound)),
    body,
  );
  showView(shownView);
  restore();
  window.addEventListener("popstate", restore);
  document.addEventListener("keydown", (event) => {
    const isTyping = event.target instanceof Element && event.target.matches("input, select");
    if (event.key === "Escape" && !isTyping && selectedId !== undefined) select(undefined);
  });

  /** For everything chosen outside the 3D view: the picture follows, even behind another tab. */
  function open(id: string): void {
    select(id);
    roomsView.goTo(id);
  }

  /** For links in the details: what they lead to may be far away in the view. */
  function openLinked(id: string): void {
    open(id);
    view.querySelector(SELECTED)?.scrollIntoView({ block: "nearest" });
  }

  function select(id: string | undefined): void {
    selectedId = id;
    keepInPlace(
      () => (lastClicked && view.contains(lastClicked) ? lastClicked : undefined),
      () => {
        roomsView.showSelected(id, highlightsFor(house, id));
        electricalView.showSelected(id);
        markSelected(issuesView, id);
        showDetails();
      },
    );
    // On a phone the details cover the lower part, perhaps just where the click was.
    const isOrigin = lastClicked instanceof HTMLElement && lastClicked.dataset.id === id;
    if (isOrigin && view.contains(lastClicked ?? null)) {
      lastClicked?.scrollIntoView({ block: "nearest" });
    }
    updateAddress();
  }

  function showView(name: ViewName): void {
    scrollTops.set(shownView, view.scrollTop);
    shownView = name;
    tabs.setActive(name);
    const nodes = { rooms: roomsView.node, electrical: electricalView.node, issues: issuesView };
    view.replaceChildren(nodes[name]);
    view.scrollTop = scrollTops.get(name) ?? 0;
    updateAddress();
  }

  function showDetails(): void {
    const details =
      selectedId === undefined
        ? undefined
        : renderDetails(house, selectedId, {
            select: openLinked,
            close: () => select(undefined),
            showInRoom,
          });
    body.classList.toggle("has-details", details !== undefined);
    // The view itself stays in the page, otherwise it would lose its scroll position.
    detailsNode?.remove();
    if (details) body.append(details);
    detailsNode = details;
  }

  function openFound({ kind, id }: SearchEntry): void {
    if (kind === "room") {
      showRoom(id);
      return;
    }
    open(id);
    if (findRoomItem(house, id)) showView("rooms");
    else showInPanel();
  }

  function showRoom(id: string): void {
    select(undefined);
    showView("rooms");
    roomsView.enterRoom(id);
  }

  function showInRoom(id: string): void {
    showView("rooms");
    roomsView.goTo(id);
  }

  function showInPanel(): void {
    electricalView.showPanels();
    showView("electrical");
    view.querySelector(SELECTED)?.scrollIntoView({ block: "center" });
  }

  /** One step back in the browser leads to what was shown before. */
  function updateAddress(): void {
    if (isAddressOutdated) return;
    isAddressOutdated = true;
    // One click may change room, selection and view; together they are one step.
    queueMicrotask(() => {
      const roomId = shownView === "rooms" ? roomsView.shownRoomId() : undefined;
      const hash = formatPlace({ view: shownView, id: selectedId ?? roomId });
      const isFirst = location.hash === "";
      if (hash !== location.hash) {
        if (isRestoring || isFirst) history.replaceState(null, "", hash);
        else history.pushState(null, "", hash);
      }
      isAddressOutdated = false;
      isRestoring = false;
    });
  }

  function restore(): void {
    const place = parsePlace(location.hash, VIEW_NAMES);
    if (!place) return;
    isRestoring = true;
    showView(place.view);
    const { id } = place;
    if (id !== undefined && titleOf(house, id) !== undefined) open(id);
    else if (id !== undefined && findRoom(house, id)) showRoom(id);
    else {
      select(undefined);
      if (place.view === "rooms") roomsView.leaveRoom();
    }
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
