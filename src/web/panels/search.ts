/** Search in the page header. It works in every view and leads to what was found. */
import type { House } from "../../house/house.ts";
import { UI } from "../../texts/de.ts";
import { button, element } from "../dom.ts";
import { buildSearchIndex, type SearchEntry, search } from "../searchIndex.ts";

const MAX_RESULTS = 8;

export function renderSearch(house: House, onChoose: (entry: SearchEntry) => void): HTMLElement {
  const index = buildSearchIndex(house);
  const input = element("input", "");
  input.type = "search";
  input.placeholder = UI.searchPlaceholder;
  input.ariaLabel = UI.search;
  const results = element("ul", "list results");
  results.hidden = true;
  const node = element("search", "search", input, results);

  const close = (): void => {
    results.hidden = true;
  };
  const choose = (entry: SearchEntry): void => {
    input.value = "";
    // Otherwise the keys for walking would still be typed into the field.
    input.blur();
    close();
    onChoose(entry);
  };
  const showResults = (): void => {
    const found = search(index, input.value);
    const rows = found.slice(0, MAX_RESULTS).map((entry) =>
      element(
        "li",
        "",
        resultButton(entry, () => choose(entry)),
      ),
    );
    const hiddenCount = found.length - rows.length;
    if (found.length === 0) rows.push(element("li", "muted", UI.noResults));
    if (hiddenCount > 0) rows.push(element("li", "muted", UI.moreResults(hiddenCount)));
    results.replaceChildren(...rows);
    results.hidden = input.value.trim() === "";
  };

  input.addEventListener("input", showResults);
  input.addEventListener("focus", showResults);
  input.addEventListener("keydown", ({ key }) => {
    const [best] = search(index, input.value);
    if (key === "Enter" && best) choose(best);
  });
  node.addEventListener("keydown", ({ key }) => {
    if (key === "Escape") close();
  });
  document.addEventListener("pointerdown", ({ target }) => {
    if (target instanceof Node && !node.contains(target)) close();
  });
  node.addEventListener("focusout", ({ relatedTarget }) => {
    if (relatedTarget instanceof Node && !node.contains(relatedTarget)) close();
  });
  return node;
}

function resultButton(entry: SearchEntry, onClick: () => void): HTMLButtonElement {
  const kind = entry.kind === "room" ? UI.details.room : entry.id;
  const secondLine = [kind, entry.place].filter(Boolean).join(" · ");
  return button([entry.name, element("span", "id", secondLine)], onClick, "entry");
}
