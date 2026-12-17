// Scans the whole git history for words that must never be in the repository.
// The words come from the secret FORBIDDEN_WORDS (newline- or comma-separated, case-insensitive,
// matched as substrings); FORBIDDEN_ALLOW lists whole lowercase tokens that are allowed even if
// they contain one. Locally each finding also shows the line it was found on; on CI (whose logs
// may be public) the output never shows a matched word or its line, only the object type, the
// place, the line number and the commit.
import { execFileSync, spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

/** Splits a list given as lines or commas into trimmed, lowercase, non-empty entries. */
export function parseList(raw) {
  return [
    ...new Set(
      (raw ?? "")
        .split(/[\n,]/)
        .map((w) => w.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Removes what never counts as a match: npm integrity values, long hex tokens, allowed tokens. */
function neutralize(line, allow) {
  let out = line
    .toLowerCase()
    .replace(/"integrity"\s*:\s*"[^"]*"/g, " ")
    .replace(/(?<![0-9a-z])[0-9a-f]{16,}(?![0-9a-z])/g, " ");
  for (const a of allow) {
    out = out.replace(new RegExp(`(?<![0-9a-z])${escapeRe(a)}(?![0-9a-z])`, "g"), " ");
  }
  return out;
}

/** The forbidden words a single line contains (pure; for local reports only, never for CI logs). */
export function forbiddenWordsIn(line, words, allow = []) {
  const text = neutralize(line, allow);
  return words.filter((w) => text.includes(w));
}

/** Whether a single line contains a forbidden word (pure; the word is never returned). */
export function lineHasForbidden(line, words, allow = []) {
  return forbiddenWordsIn(line, words, allow).length > 0;
}

/** 1-based numbers of the lines of `text` that contain a forbidden word. */
export function findForbiddenLines(text, words, allow = []) {
  const lines = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (lineHasForbidden(line, words, allow)) lines.push(i + 1);
  });
  return lines;
}

/**
 * Blanks the signatures of a commit or tag object, keeping its line numbers: the `gpgsig` and
 * `gpgsig-sha256` headers with their continuation lines (a signed commit, such as a merge made on
 * GitHub) and a signature block at the end of a tag's message. Their base64 is random, so it can
 * spell a forbidden word by chance, and it never holds text anyone wrote.
 */
export function blankSignatures(text) {
  const lines = text.split(/\r?\n/);
  let inHeader = true;
  let inGpgsig = false;
  let inBlock = false;
  return lines
    .map((line) => {
      if (inHeader) {
        if (line === "") {
          inHeader = false;
          inGpgsig = false;
          return line;
        }
        if (/^gpgsig(-sha256)? /.test(line)) inGpgsig = true;
        else if (!line.startsWith(" ")) inGpgsig = false;
        return inGpgsig ? "" : line;
      }
      if (/^-----BEGIN (PGP|SSH) SIGNATURE-----$/.test(line)) inBlock = true;
      const out = inBlock ? "" : line;
      if (/^-----END (PGP|SSH) SIGNATURE-----$/.test(line)) inBlock = false;
      return out;
    })
    .join("\n");
}

function git(args) {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 30 });
}

/** Reads every object with `git cat-file --batch`; returns { sha, type, body }[]. */
export function readObjects(shas) {
  const res = spawnSync("git", ["cat-file", "--batch"], {
    input: shas.join("\n") + "\n",
    maxBuffer: 1 << 30,
  });
  if (res.status !== 0) throw new Error("git cat-file failed");
  const buf = res.stdout;
  const out = [];
  let pos = 0;
  while (pos < buf.length) {
    const nl = buf.indexOf(0x0a, pos);
    const [sha, type, size] = buf.subarray(pos, nl).toString("utf8").split(" ");
    const len = Number(size);
    out.push({ sha, type, body: buf.subarray(nl + 1, nl + 1 + len) });
    pos = nl + 1 + len + 1;
  }
  return out;
}

export const isBinary = (buf) => buf.subarray(0, 8000).includes(0);

/** The commit that first added a blob or tree to the scanned history (short hash), or "?". */
function firstCommitWith(sha, cache) {
  if (!cache.has(sha)) {
    const out = git([
      "log",
      "-t",
      "--reverse",
      "--format=%h",
      `--find-object=${sha}`,
      "HEAD",
      "--tags",
    ]);
    cache.set(sha, out.split("\n").find(Boolean) ?? "?");
  }
  return cache.get(sha);
}

/** Scans the repository; returns the findings as printable strings (the text only if showText). */
export function scanRepository(words, allow, showText = false) {
  const findings = [];
  const commits = new Map();
  const inCommit = (sha) => `first in commit ${firstCommitWith(sha, commits)}`;
  const withText = (lines, n) => (showText ? `: ${lines[n - 1].trim()}` : "");
  // The history being tested and our tags, not every ref: on CI the clone also holds other
  // branches, such as Dependabot's, whose messages quote upstream commit hashes.
  const listed = git(["rev-list", "--objects", "HEAD", "--tags"])
    .split("\n")
    .filter(Boolean)
    .map((l) => {
      const i = l.indexOf(" ");
      return i < 0 ? { sha: l, path: "" } : { sha: l.slice(0, i), path: l.slice(i + 1) };
    });
  const paths = new Map(listed.map((o) => [o.sha, o.path]));
  for (const o of listed) {
    if (o.path && lineHasForbidden(o.path, words, allow)) {
      const text = showText ? `: ${o.path}` : "";
      findings.push(
        `path: object ${o.sha.slice(0, 10)} (a path of a tree or blob), ${inCommit(o.sha)}${text}`,
      );
    }
  }
  for (const obj of readObjects([...paths.keys()])) {
    const short = obj.sha.slice(0, 10);
    if (obj.type === "blob") {
      if (isBinary(obj.body)) continue;
      const text = obj.body.toString("utf8");
      const lines = text.split(/\r?\n/);
      for (const n of findForbiddenLines(text, words, allow)) {
        findings.push(
          `blob ${short} ${paths.get(obj.sha) ?? ""} line ${n}, ${inCommit(obj.sha)}${withText(lines, n)}`,
        );
      }
    } else if (obj.type === "commit" || obj.type === "tag") {
      // Header lines carry author, committer and tagger names and e-mails; the rest is the message.
      const text = obj.body.toString("utf8");
      const lines = text.split(/\r?\n/);
      for (const n of findForbiddenLines(blankSignatures(text), words, allow)) {
        findings.push(`${obj.type} ${short} (header or message) line ${n}${withText(lines, n)}`);
      }
    }
  }
  return findings;
}

function main() {
  const words = parseList(process.env["FORBIDDEN_WORDS"]);
  const allow = parseList(process.env["FORBIDDEN_ALLOW"]);
  if (words.length === 0) {
    const inCi = process.env["GITHUB_ACTIONS"] === "true";
    const onMain =
      process.env["GITHUB_EVENT_NAME"] === "push" &&
      process.env["GITHUB_REF"] === "refs/heads/main";
    if (inCi && onMain) {
      console.error("FORBIDDEN_WORDS is empty on a push to main: the secret is missing.");
      process.exit(1);
    }
    console.log(
      "FORBIDDEN_WORDS is empty: nothing to check (no secret here, or a pull request from a fork).",
    );
    return;
  }
  const findings = scanRepository(words, allow, process.env["GITHUB_ACTIONS"] !== "true");
  for (const f of findings) console.log(f);
  console.log(`${findings.length} finding(s).`);
  process.exit(findings.length > 0 ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
