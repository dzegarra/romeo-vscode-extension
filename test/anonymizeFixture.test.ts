import { describe, expect, it } from "vitest";
import { buildAnonymizer } from "../scripts/anonymize-fixture.mjs";

const REAL_ID = "5f2c1a3e-8b7d-4c6e-9a10-2b3c4d5e6f70";
const OTHER_ID = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d";
const PROCESS_ID = "adcc42ab-9882-485e-a3ed-7678f01f66bc";
const ORG = "acme-test-org";
const opts = { salt: "unit-test-salt", org: ORG };

/** Synthetic answer: no real data. */
const sample = () => ({
  processTemplateId: PROCESS_ID,
  count: 2,
  value: [
    {
      id: 7,
      rev: 3,
      url: `https://dev.azure.com/${ORG}/_apis/wit/workItems/7`,
      fields: {
        "System.State": "Active",
        "System.AssignedTo": {
          displayName: "Real Person",
          url: `https://spsprodweu1.vssps.visualstudio.com/Aabc/_apis/Identities/${REAL_ID}`,
          _links: {
            avatar: {
              href: `https://dev.azure.com/${ORG}/_apis/GraphProfile/MemberAvatars/aad.QUJDREVGR0g`,
            },
          },
          id: REAL_ID,
          uniqueName: "real.person@contoso.com",
          imageUrl: `https://dev.azure.com/${ORG}/_api/_common/identityImage?id=${REAL_ID}`,
          descriptor: "aad.QUJDREVGR0g",
        },
        "System.History": "Ping real.person@contoso.com and stranger@other.org",
        "System.CreatedBy": "Real Person <real.person@contoso.com>",
      },
    },
    {
      id: 8,
      fields: {
        "System.AssignedTo": {
          displayName: "Another One",
          id: OTHER_ID,
          uniqueName: "another@contoso.com",
          imageUrl: "https://example.invalid/x",
          descriptor: "msa.WFlaMTIzNDU2",
        },
      },
    },
  ],
});

const run = (o = opts) => {
  const data = sample();
  return buildAnonymizer([data], o)(JSON.stringify(data, null, 2));
};

describe("buildAnonymizer", () => {
  it("is deterministic across calls and with the same salt", () => {
    expect(run()).toBe(run());
  });

  it("changes the substitutes with another salt", () => {
    expect(run({ ...opts, salt: "another-salt" })).not.toBe(run());
  });

  it("removes every e-mail, identity id, descriptor, name and the organization", () => {
    const out = run();
    expect(out).not.toMatch(/contoso|other\.org|Real Person|Another One|real\.person/i);
    expect(out).not.toContain(REAL_ID);
    expect(out).not.toContain(OTHER_ID);
    expect(out).not.toContain("QUJDREVGR0g");
    expect(out).not.toContain("WFlaMTIzNDU2");
    expect(out).not.toContain(ORG);
    const mails = out.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]+/g) ?? [];
    expect(mails.length).toBeGreaterThan(0);
    for (const m of mails) expect(m).toMatch(/@example\.test$/);
  });

  it("maps one person to the same substitutes everywhere", () => {
    const out = run();
    const assigned = JSON.parse(out).value[0].fields["System.AssignedTo"];
    expect(assigned.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(assigned.id).not.toBe(JSON.parse(out).value[1].fields["System.AssignedTo"].id);
    expect(assigned.imageUrl).toContain(assigned.id);
    expect(assigned.descriptor.startsWith("aad.")).toBe(true);
    expect(assigned.descriptor).toHaveLength("aad.QUJDREVGR0g".length);
    expect(JSON.parse(out).value[0].fields["System.CreatedBy"]).toBe(
      `${assigned.displayName} <${assigned.uniqueName}>`,
    );
  });

  it("gives the same person the same substitute when another file lists it", () => {
    const a = sample();
    const b = { value: [{ createdBy: a.value[0]!.fields["System.AssignedTo"] }] };
    const text = buildAnonymizer([a, b], opts)(JSON.stringify(b));
    const id = JSON.parse(run()).value[0].fields["System.AssignedTo"].id;
    expect(JSON.parse(text).value[0].createdBy.id).toBe(id);
  });

  it("leaves work item ids, revisions, states and non-identity GUIDs alone", () => {
    const out = JSON.parse(run());
    expect(out.processTemplateId).toBe(PROCESS_ID);
    expect(out.value[0].id).toBe(7);
    expect(out.value[0].rev).toBe(3);
    expect(out.value[0].fields["System.State"]).toBe("Active");
    expect(out.value[0].url).toBe("https://dev.azure.com/example-org/_apis/wit/workItems/7");
  });

  it("never puts the letters a or b in a substitute id or descriptor", () => {
    for (let i = 0; i < 200; i++) {
      const person = {
        displayName: "P",
        id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
        uniqueName: `p${i}@x.org`,
        descriptor: `aad.${"Q".repeat(40)}${i}`,
        imageUrl: "u",
      };
      const out = JSON.parse(buildAnonymizer([person], opts)(JSON.stringify(person)));
      expect(out.id).toMatch(
        /^[0-9cdef]{8}-[0-9cdef]{4}-4[0-9cdef]{3}-[89][0-9cdef]{3}-[0-9cdef]{12}$/,
      );
      expect(out.descriptor.slice(4)).not.toMatch(/[abAB]/);
    }
  });

  it("refuses an empty salt", () => {
    expect(() => buildAnonymizer([], { salt: "", org: ORG })).toThrow(/FIXTURE_SALT/);
  });
});
