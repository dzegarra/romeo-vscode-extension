// Builds the CHANGELOG.md section of a release from the commits on main since the last tag.
//   node scripts/changelog.mjs            prints the entries (release-it shows them before it asks)
//   node scripts/changelog.mjs <version>  writes "## <version>" into CHANGELOG.md (release-it's after:bump hook)
// Entries written by hand under "## Unreleased" win over the commits. The release workflow builds the
// GitHub release notes from the section, so writing fails when it would be empty.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const FILE = "CHANGELOG.md";
const UNRELEASED = "## Unreleased";
// Release bookkeeping that says nothing about the extension.
const SKIP = [/^Release \d/, /changelog/i];

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();

function lastTag() {
  try {
    return git("describe", "--tags", "--abbrev=0", "--match", "v*");
  } catch {
    return "";
  }
}

/** One entry per commit on main (merged pull requests count once, by their title), oldest first. */
function commitEntries() {
  const tag = lastTag();
  const range = tag ? `${tag}..HEAD` : "HEAD";
  const log = git("log", "--first-parent", "--reverse", "--format=%P%x1f%s%x1f%b%x1e", range);
  const entries = [];
  for (const record of log.split("\x1e")) {
    const [parents, subject, body = ""] = record.trim().split("\x1f");
    if (!subject) continue;
    const isMerge = parents.trim().split(" ").length > 1;
    // GitHub puts the pull request's title on the first line of the merge commit's body.
    let text = isMerge ? body.trim().split("\n")[0] || subject : subject;
    text = text.replace(/^\d{3}[- ]+/, "").trim(); // spec number of a spec branch
    if (!text || SKIP.some((re) => re.test(text))) continue;
    entries.push(`- ${text[0].toUpperCase()}${text.slice(1)}`);
  }
  return entries;
}

/** The lines under "## Unreleased", and where that section ends. */
function unreleased(lines) {
  const start = lines.indexOf(UNRELEASED);
  if (start < 0) return { start, end: start, body: "" };
  let end = lines.findIndex((line, i) => i > start && line.startsWith("## "));
  if (end < 0) end = lines.length;
  return {
    start,
    end,
    body: lines
      .slice(start + 1, end)
      .join("\n")
      .trim(),
  };
}

const lines = readFileSync(FILE, "utf8").split("\n");
const section = unreleased(lines);
const handWritten = section.body;
const body = handWritten || commitEntries().join("\n");

const version = process.argv[2];
if (!version) {
  process.stdout.write(body ? `${body}\n` : "");
  process.exit(0);
}
if (!body) {
  console.error(`No commits since the last release and nothing under "${UNRELEASED}" in ${FILE}.`);
  process.exit(1);
}
if (lines.some((line) => line === `## ${version}` || line.startsWith(`## ${version} `))) {
  console.error(`${FILE} already has a "## ${version}" section.`);
  process.exit(1);
}

// Pre-releases use an odd minor (0.1.x, 0.3.x).
const preRelease = Number(version.split(".")[1]) % 2 === 1 ? " (pre-release)" : "";
const date = new Date().toISOString().slice(0, 10);
const heading = `## ${version}${preRelease} - ${date}`;
const newSection = [UNRELEASED, "", heading, "", body, ""];

let out;
if (section.start >= 0) {
  out = [...lines.slice(0, section.start), ...newSection, ...lines.slice(section.end)];
} else {
  const first = lines.findIndex((line) => line.startsWith("## "));
  const at = first < 0 ? lines.length : first;
  out = [...lines.slice(0, at), ...newSection, ...lines.slice(at)];
}
writeFileSync(FILE, out.join("\n"));
execFileSync("npx", ["oxfmt", FILE], { stdio: "inherit" });
console.log(`${FILE}: wrote "${heading}".`);
