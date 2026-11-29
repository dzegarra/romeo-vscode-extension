// Pure anonymizer for recorded fixtures (used by scripts/record-fixtures.mjs).
//
// Every person found in the answers (an object with displayName plus uniqueName,
// descriptor or imageUrl, or an authenticated user) gets stable substitutes derived
// from HMAC-SHA256(salt, real identity key): the same person maps to the same
// GUID, descriptors, name and e-mail in every file and every recording.
// Work item ids, revisions, type/state names, dates and non-identity GUIDs
// (process templates, projects, link types...) are left alone.
import { createHmac } from "node:crypto";

export const EMAIL_DOMAIN = "example.test";
const FIRST = [
  "Ada",
  "Alan",
  "Grace",
  "Linus",
  "Edsger",
  "Barbara",
  "Donald",
  "Margaret",
  "Dennis",
  "Radia",
  "Ken",
  "Frances",
  "Tim",
  "Hedy",
  "John",
  "Katherine",
];
const LAST = [
  "Lovelace",
  "Turing",
  "Hopper",
  "Torvalds",
  "Dijkstra",
  "Liskov",
  "Knuth",
  "Hamilton",
  "Ritchie",
  "Perlman",
  "Thompson",
  "Allen",
  "Berners",
  "Lamarr",
  "Backus",
  "Johnson",
];

const reEscape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * @param {unknown[]} answers every answer that will be written (identities are collected from them)
 * @param {{ salt: string, org: string, fakeOrg?: string }} options
 * @returns {(text: string) => string} replaces the identities in a serialized answer
 */
export function buildAnonymizer(answers, { salt, org, fakeOrg = "example-org" }) {
  if (!salt) throw new Error("FIXTURE_SALT is empty: set it in .env before recording.");
  const digest = (label, key) => createHmac("sha256", salt).update(`${label}:${key}`).digest();

  const canonical = new Map(); // any identity string → canonical key of the person
  const persons = new Map(); // canonical key → substitutes
  const usedNames = new Set();
  const replacements = new Map(); // original string → placeholder

  const add = (from, to) => {
    if (typeof from !== "string" || from.length <= 2 || replacements.has(from)) return;
    replacements.set(from, to);
    // Case variants of GUIDs appear in URLs and rich text.
    if (/^[0-9a-f-]{36}$/i.test(from)) {
      replacements.set(from.toUpperCase(), to.toUpperCase());
      replacements.set(from.toLowerCase(), to.toLowerCase());
    }
  };

  // Substitutes never contain the letters a or b (the history scanner reads short a-f hex
  // runs as ids): every nibble goes through this table.
  const NIBBLE = "0123456789cdefcd";
  const guid = (key) => {
    const b = digest("id", key);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x1f) | 0x80; // variant 8 or 9
    const h = Array.from(b.subarray(0, 16), (x) => NIBBLE[x >> 4] + NIBBLE[x & 0x0f]).join("");
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
  };
  /** Same shape as the real descriptor: its `xxx.` prefix and a base64url body of the same length. */
  const descriptor = (label, real, key) => {
    const dot = real.indexOf(".");
    const prefix = dot > 0 ? real.slice(0, dot + 1) : "";
    const len = Math.max(8, real.length - prefix.length);
    let body = "";
    for (let i = 0; body.length < len; i++) {
      body += digest(`${label}:${i}`, key)
        .toString("base64url")
        .replace(/[abAB]/g, (c) => ({ a: "c", b: "d", A: "C", B: "D" })[c]);
    }
    return prefix + body.slice(0, len);
  };
  const nameFor = (key) => {
    const b = digest("name", key);
    let i = b.readUInt16BE(0) % (FIRST.length * LAST.length);
    for (let tries = 0; tries < FIRST.length * LAST.length; tries++) {
      const name = `${FIRST[i % FIRST.length]} ${LAST[Math.floor(i / FIRST.length)]}`;
      if (!usedNames.has(name)) {
        usedNames.add(name);
        return name;
      }
      i = (i + 1) % (FIRST.length * LAST.length);
    }
    throw new Error("Too many distinct people for the name list.");
  };

  const visit = (v) => {
    if (Array.isArray(v)) return v.forEach(visit);
    if (!v || typeof v !== "object") return;
    const isIdentity =
      typeof v.displayName === "string" &&
      (typeof v.uniqueName === "string" || typeof v.descriptor === "string" || "imageUrl" in v);
    const isAuthUser = typeof v.providerDisplayName === "string";
    if ((isIdentity && !("defaultTeam" in v) && !("projectId" in v)) || isAuthUser) {
      const keys = [v.id, v.uniqueName, v.descriptor, v.subjectDescriptor].filter(
        (k) => typeof k === "string" && k !== "",
      );
      const known = keys.map((k) => canonical.get(k)).find(Boolean);
      const key = known ?? keys[0];
      if (key) {
        keys.forEach((k) => canonical.set(k, key));
        if (!persons.has(key)) {
          const name = nameFor(key);
          persons.set(key, {
            name,
            mail: `${name.toLowerCase().replace(/ /g, ".")}@${EMAIL_DOMAIN}`,
          });
        }
        const p = persons.get(key);
        add(v.uniqueName, p.mail);
        add(v.mailAddress, p.mail);
        add(v.mail, p.mail);
        add(v.properties?.Account?.$value, p.mail);
        add(v.displayName, p.name);
        add(v.providerDisplayName, p.name);
        add(v.customDisplayName, p.name);
        if (typeof v.id === "string") add(v.id, guid(key));
        // The identity url can carry another id than `id` (the storage key).
        const urlId = /\/_apis\/Identities\/([0-9a-f-]{36})/i.exec(v.url ?? "")?.[1];
        if (urlId) add(urlId, guid(key));
        if (typeof v.descriptor === "string")
          add(v.descriptor, descriptor("descriptor", v.descriptor, key));
        if (typeof v.subjectDescriptor === "string")
          add(v.subjectDescriptor, descriptor("subject", v.subjectDescriptor, key));
      }
    }
    // Per-organization GUIDs that are not identities but fingerprint the organization:
    // process state ids, merge ids and policy evaluation ids (the process template and
    // work item type ids stay: they are well known).
    const isGuid = (x) =>
      typeof x === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x);
    if ("stateCategory" in v && isGuid(v.id)) add(v.id, guid(`state:${v.id.toLowerCase()}`));
    for (const k of ["mergeId", "evaluationId"])
      if (isGuid(v[k])) add(v[k], guid(`${k}:${v[k].toLowerCase()}`));
    Object.values(v).forEach(visit);
  };
  answers.forEach(visit);

  const pairs = [...replacements].sort((a, b) => b[0].length - a[0].length);
  const escapeJson = (s) => JSON.stringify(s).slice(1, -1);
  const orgRe = reEscape(org);

  return (text) => {
    let out = text;
    for (const [from, to] of pairs) {
      out = out.split(escapeJson(from)).join(escapeJson(to));
      out = out.split(encodeURIComponent(from)).join(encodeURIComponent(to));
    }
    // The account id in identity urls (vssps host) is the organization's: substitute it too.
    out = out.replace(
      /(vssps\.visualstudio\.com\/A)([0-9a-f]{8}-[0-9a-f-]{27})/gi,
      (_m, head, id) => head + guid(`account:${id.toLowerCase()}`),
    );
    return (
      out
        .replace(
          new RegExp(`https://${orgRe}\\.visualstudio\\.com`, "gi"),
          `https://${fakeOrg}.visualstudio.com`,
        )
        .replace(new RegExp(`dev\\.azure\\.com/${orgRe}\\b`, "gi"), `dev.azure.com/${fakeOrg}`)
        // Any e-mail left (in rich text, history...) becomes a placeholder.
        .replace(
          new RegExp(
            `[A-Za-z0-9._%+-]+@(?!${reEscape(EMAIL_DOMAIN)})[A-Za-z0-9.-]+\\.[A-Za-z]{2,}`,
            "g",
          ),
          `someone@${EMAIL_DOMAIN}`,
        )
        .replace(new RegExp(`\\b${orgRe}\\b`, "gi"), fakeOrg)
    );
  };
}
