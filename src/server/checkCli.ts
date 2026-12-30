/** `npm run check`: prints all issues and fails if there are errors. */
import { CLI, issueText, SEVERITY_NAMES } from "../texts/de.ts";
import { readConfig } from "./config.ts";
import { loadHouse } from "./loadHouse.ts";

const { issues } = await loadHouse(readConfig(process.env).houseDir);
for (const issue of issues) {
  console.log(`${SEVERITY_NAMES[issue.severity]}  ${issue.subject}: ${issueText(issue)}`);
}
const errorCount = issues.filter((issue) => issue.severity === "error").length;
console.log(CLI.summary(errorCount, issues.length - errorCount));
process.exitCode = errorCount > 0 ? 1 : 0;
