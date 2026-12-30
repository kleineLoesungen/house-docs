/** Result of the checks. */
import type { Issue } from "../../house/check.ts";
import { issueText, SEVERITY_NAMES, UI } from "../../texts/de.ts";
import { button, element } from "../dom.ts";

/** @param canSelect tells whether a subject is a device, panel or cable that can be opened */
export function renderIssues(
  issues: Issue[],
  canSelect: (id: string) => boolean,
  select: (id: string) => void,
): HTMLElement {
  if (issues.length === 0) return element("div", "page", element("p", "", UI.issuesNone));

  const errorsFirst = issues.toSorted((a, b) => a.severity.localeCompare(b.severity));
  const rows = errorsFirst.map((issue) => {
    const subject = canSelect(issue.subject)
      ? button(issue.subject, () => select(issue.subject))
      : element("span", "id", issue.subject);
    return element(
      "li",
      `issue ${issue.severity}`,
      element("strong", "", SEVERITY_NAMES[issue.severity]),
      element("div", "", subject, element("p", "", issueText(issue))),
    );
  });
  return element("div", "page", element("ul", "", ...rows));
}
