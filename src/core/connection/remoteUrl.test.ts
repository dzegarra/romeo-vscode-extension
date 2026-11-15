import { describe, expect, it } from "vitest";
import { parseRemoteUrl } from "./remoteUrl";

describe("parseRemoteUrl (001/FR-001, API-ORG-3)", () => {
  it.each([
    [
      "https://dev.azure.com/example-org/My%20Agile%20Project/_git/repo",
      "example-org",
      "My Agile Project",
      "repo",
    ],
    [
      "https://user@dev.azure.com/example-org/My%20Agile%20Project/_git/repo",
      "example-org",
      "My Agile Project",
      "repo",
    ],
    [
      "https://example-org@dev.azure.com/example-org/Proj/_git/my%20repo",
      "example-org",
      "Proj",
      "my repo",
    ],
    ["https://example-org.visualstudio.com/Proj/_git/repo", "example-org", "Proj", "repo"],
    [
      "https://example-org.visualstudio.com/DefaultCollection/Proj/_git/repo",
      "example-org",
      "Proj",
      "repo",
    ],
    [
      "https://example-org.visualstudio.com/defaultcollection/Proj/_git/repo/",
      "example-org",
      "Proj",
      "repo",
    ],
    [
      "git@ssh.dev.azure.com:v3/example-org/My%20Agile%20Project/repo",
      "example-org",
      "My Agile Project",
      "repo",
    ],
    [
      "example-org@vs-ssh.visualstudio.com:v3/example-org/My%20Agile%20Project/ado-vscode-extension",
      "example-org",
      "My Agile Project",
      "ado-vscode-extension",
    ],
    ["ssh://git@ssh.dev.azure.com/v3/example-org/Proj/repo", "example-org", "Proj", "repo"],
    ["https://dev.azure.com/example-org/Proj/_git/repo.git", "example-org", "Proj", "repo"],
    [
      "https://dev.azure.com/example-org/Caf%C3%A9%20%26%20Co/_git/r",
      "example-org",
      "Café & Co",
      "r",
    ],
  ])("%s", (url, org, project, repo) => {
    expect(parseRemoteUrl(url)).toEqual({ org, project, repo });
  });

  it.each([
    "https://github.com/owner/repo.git",
    "git@github.com:owner/repo.git",
    "https://gitlab.example.com/a/b",
    "https://dev.azure.com/example-org",
    "https://dev.azure.com/example-org/Proj/_wiki/x",
    "not a url",
    "",
  ])("not Azure DevOps: %s", (url) => {
    expect(parseRemoteUrl(url)).toBeUndefined();
  });
});
