// Fails unless CHANGELOG.md has a "## <version>" section. The release workflow builds the
// GitHub release notes from that section, so release-it runs this before it commits and tags.
import { readFileSync } from "node:fs";

const version = process.argv[2];
if (!version) {
  console.error("Usage: node scripts/check-changelog.mjs <version>");
  process.exit(2);
}
const lines = readFileSync("CHANGELOG.md", "utf8").split("\n");
if (!lines.some((line) => line.startsWith(`## ${version} `) || line === `## ${version}`)) {
  console.error(`CHANGELOG.md has no "## ${version}" section. Write it and commit it first.`);
  process.exit(1);
}
