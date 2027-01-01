/** Result of the checks. */
import type { Issue } from "../../house/check.ts";
import { issueText, SEVERITY_NAMES, UI } from "../../texts/de.ts";
import { button, element } from "../dom.ts";

/** Issues with the same text, for example all devices without a height. */
interface IssueGroup {
  severity: Issue["severity"];
  text: string;
  subjects: string[];
}

/** @param titleOf name and place of a device, panel or cable; other subjects cannot be opened */
export function renderIssues(
  issues: Issue[],
  titleOf: (id: string) => string | undefined,
  select: (id: string) => void,
): HTMLElement {
  if (issues.length === 0) return element("div", "page", element("p", "", UI.issuesNone));

  const rows = groupByText(issues).map((group) => {
    const subjects = group.subjects.map((subject) => {
      const id = element("span", "id", subject);
      const title = titleOf(subject);
      if (!title) return id;
      const node = button([title, id], () => select(subject), "entry");
      node.dataset.id = subject;
      return node;
    });
    return element(
      "li",
      `issue ${group.severity}`,
      element("strong", "", SEVERITY_NAMES[group.severity]),
      element("div", "stack", element("p", "", group.text), element("div", "group", ...subjects)),
    );
  });
  return element("div", "page", element("ul", "panel issues", ...rows));
}

/** Errors first, then small groups, because large ones are usually routine work. */
function groupByText(issues: Issue[]): IssueGroup[] {
  const groups = new Map<string, IssueGroup>();
  for (const issue of issues) {
    const text = issueText(issue);
    const key = `${issue.severity} ${text}`;
    const group = groups.get(key) ?? { severity: issue.severity, text, subjects: [] };
    group.subjects.push(issue.subject);
    groups.set(key, group);
  }
  return [...groups.values()].sort(
    (a, b) => a.severity.localeCompare(b.severity) || a.subjects.length - b.subjects.length,
  );
}
