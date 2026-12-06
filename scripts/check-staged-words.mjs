// Rejects a commit whose staged files (or, with --message <file>, whose message) contain a word
// that must never be in the repository. It is the early, local half of scripts/check-words.mjs,
// which scans the whole history on pre-push and on CI: same FORBIDDEN_WORDS and FORBIDDEN_ALLOW,
// same matching. It runs only locally (pre-commit and commit-msg hooks), so it names the words,
// the files, the lines and their text, and says how to fix them.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { forbiddenWordsIn, isBinary, parseList, readObjects } from "./check-words.mjs";

/**
 * The findings in one text: { line, words, text }[] with 1-based line numbers (pure).
 * @param {string} text
 * @param {string[]} words
 * @param {string[]} [allow]
 */
export function findForbiddenInText(text, words, allow = []) {
  const found = [];
  text.split(/\r?\n/).forEach((line, i) => {
    const hit = forbiddenWordsIn(line, words, allow);
    if (hit.length > 0) found.push({ line: i + 1, words: hit, text: line.trim() });
  });
  return found;
}

/** Drops the lines git strips from a commit message: comments and everything below the scissors. */
export function commitMessageText(raw) {
  const lines = [];
  for (const line of raw.split(/\r?\n/)) {
    if (/^# -+ >8 -+/.test(line)) break;
    if (!line.startsWith("#")) lines.push(line);
  }
  return lines.join("\n");
}

/**
 * The report shown when something was found, or "" when nothing was (pure).
 * @param {{ place: string, kind: "file" | "path" | "message", line?: number, words: string[], text: string }[]} findings
 */
export function formatReport(findings) {
  if (findings.length === 0) return "";
  const words = [...new Set(findings.flatMap((f) => f.words))].sort();
  const byPlace = new Map();
  for (const f of findings) {
    // A file's name and its lines share one heading; the message has its own.
    const key = f.kind === "message" ? "\u0000message" : f.place;
    if (!byPlace.has(key)) byPlace.set(key, []);
    byPlace.get(key).push(f);
  }
  const out = [
    "",
    "✖ Commit rejected: forbidden words found.",
    "",
    "These words must never enter the repository (FORBIDDEN_WORDS in .env). The pre-push hook",
    "and CI scan the whole history for them, so a commit holding one would block every push",
    "until the history is rewritten.",
    "",
    `Words found: ${words.join(", ")}`,
    "",
  ];
  for (const list of byPlace.values()) {
    const { kind, place } = list[0];
    out.push(kind === "message" ? "  Commit message" : `  ${place}`);
    for (const f of list) {
      const hit = `[${f.words.join(", ")}]`;
      out.push(
        f.kind === "path"
          ? `    file name contains ${hit}`
          : `    line ${f.line} ${hit}: ${f.text}`,
      );
    }
  }
  const kinds = new Set(findings.map((f) => f.kind));
  out.push("", "How to fix:");
  let n = 1;
  if (kinds.has("file")) {
    out.push(
      `  ${n++}. Replace each word on the lines above with a neutral name (for example "acme" for`,
      `     a company, "work" for a folder), then stage the files again: git add <file>`,
    );
  }
  if (kinds.has("path")) {
    out.push(`  ${n++}. Rename the file or folder: git mv <old path> <new path>`);
  }
  if (kinds.has("message")) {
    out.push(
      `  ${n++}. Reword the commit message. It is saved in .git/COMMIT_EDITMSG, so you can reuse`,
      `     it: git commit -e -F .git/COMMIT_EDITMSG`,
    );
  }
  out.push(
    `  ${n++}. Commit again.`,
    "",
    "  A false positive (an allowed word that merely contains a forbidden one)? Add the whole",
    "  token, lowercase, to FORBIDDEN_ALLOW in .env and to the FORBIDDEN_ALLOW secret on GitHub.",
    "  Don't skip the check with --no-verify: pre-push and CI would reject the commit anyway.",
    "",
  );
  return out.join("\n");
}

/** The staged findings: file names and the staged content (the index, not the working tree). */
function scanStaged(words, allow) {
  const names = execFileSync(
    "git",
    ["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z", "--no-renames"],
    { encoding: "utf8" },
  )
    .split("\0")
    .filter(Boolean);
  if (names.length === 0) return [];
  const findings = [];
  for (const place of names) {
    const hit = forbiddenWordsIn(place, words, allow);
    if (hit.length > 0) findings.push({ kind: "path", place, words: hit, text: place });
  }
  // "<mode> <sha> <stage>\t<path>" per staged entry; submodules (mode 160000) have no blob.
  const entries = execFileSync("git", ["ls-files", "--stage", "-z", "--", ...names], {
    encoding: "utf8",
    maxBuffer: 1 << 30,
  })
    .split("\0")
    .filter(Boolean)
    .map((e) => {
      const tab = e.indexOf("\t");
      const [mode, sha] = e.slice(0, tab).split(" ");
      return { mode, sha, place: e.slice(tab + 1) };
    })
    .filter((e) => e.mode !== "160000");
  if (entries.length === 0) return findings;
  const bodies = new Map(readObjects(entries.map((e) => e.sha)).map((o) => [o.sha, o.body]));
  for (const { sha, place } of entries) {
    const body = bodies.get(sha);
    if (!body || isBinary(body)) continue;
    for (const f of findForbiddenInText(body.toString("utf8"), words, allow)) {
      findings.push({ kind: "file", place, ...f });
    }
  }
  return findings;
}

function main() {
  const words = parseList(process.env["FORBIDDEN_WORDS"]);
  const allow = parseList(process.env["FORBIDDEN_ALLOW"]);
  if (words.length === 0) return; // No .env here: nothing to check.
  const i = process.argv.indexOf("--message");
  const findings =
    i >= 0
      ? findForbiddenInText(
          commitMessageText(readFileSync(process.argv[i + 1], "utf8")),
          words,
          allow,
        ).map((f) => ({ kind: "message", place: "", ...f }))
      : scanStaged(words, allow);
  if (findings.length === 0) return;
  console.error(formatReport(findings));
  process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
