import { describe, expect, it } from "vitest";
import { labelIn, labelledFields } from "./fieldLabels";

const typeFields = [
  { referenceName: "Microsoft.VSTS.Build.IntegrationBuild", name: "Integration Build" },
  { referenceName: "Microsoft.VSTS.TCM.ReproSteps", name: "Repro Steps" },
  { referenceName: "Custom.NoName" },
];
const form = {
  groups: [
    {
      label: "Build",
      fields: [{ ref: "microsoft.vsts.build.integrationbuild", label: "Integrated in Build" }],
    },
  ],
};

describe("labelledFields", () => {
  it("form label first, then the field's name, then the reference name", () => {
    expect(labelledFields(typeFields, form).map((f) => f.label)).toEqual([
      "Integrated in Build",
      "Repro Steps",
      "Custom.NoName",
    ]);
  });
  it("without a form: names only", () => {
    expect(labelledFields(typeFields, undefined)[0]!.label).toBe("Integration Build");
  });
});

describe("labelIn", () => {
  it("finds the label by reference name, case ignored; unknown: the reference name", () => {
    const fields = labelledFields(typeFields, form);
    expect(labelIn(fields, "MICROSOFT.VSTS.BUILD.INTEGRATIONBUILD")).toBe("Integrated in Build");
    expect(labelIn(fields, "Custom.Missing")).toBe("Custom.Missing");
    expect(labelIn(undefined, "Custom.X")).toBe("Custom.X");
  });
});
