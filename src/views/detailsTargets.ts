import type { DetailsInputs } from "../core/details/inputs";
import { itemBranch, itemPullRequest } from "../core/details/targets";
import type { BranchRef, PullRequestFact } from "../core/sidebar/inputs";

// The flows of the details page's actions (012, research R7); the targets come from
// core/details/targets.ts.

export { itemBranch, itemPullRequest };

/** The flows of 007 and 008 as the details panel runs them (extension.ts supplies the real ones). */
export interface FlowPorts {
  inputs(id: number): DetailsInputs | undefined;
  createBranch(id: number): void | Promise<void>;
  checkOut(branch: BranchRef): void | Promise<void>;
  deleteBranch(branch: BranchRef): void | Promise<void>;
  createPullRequest(): void | Promise<void>;
  publish(key: string): void | Promise<void>;
  openPullRequest(pr: PullRequestFact): void | Promise<void>;
}

/** `DetailsFlows` of the panel set: finds the item's branch or pull request, then runs the flow. */
export function createDetailsFlows(p: FlowPorts): {
  createBranch(id: number): void | Promise<void>;
  checkout(id: number): void | Promise<void>;
  createPullRequest(id: number): void | Promise<void>;
  publish(id: number): void | Promise<void>;
  openPullRequest(id: number): void | Promise<void>;
  deleteBranch(id: number): void | Promise<void>;
} {
  const withBranch = (id: number, run: (b: BranchRef) => void | Promise<void>) => {
    const inputs = p.inputs(id);
    const b = inputs && itemBranch(inputs);
    return b ? run(b) : undefined;
  };
  const withPr = (id: number, run: (pr: PullRequestFact) => void | Promise<void>) => {
    const inputs = p.inputs(id);
    const pr = inputs && itemPullRequest(inputs);
    return pr ? run(pr) : undefined;
  };
  return {
    createBranch: (id) => p.createBranch(id),
    checkout: (id) => withBranch(id, (b) => p.checkOut(b)),
    createPullRequest: () => p.createPullRequest(),
    publish: (id) => withPr(id, (pr) => p.publish(pr.key)),
    openPullRequest: (id) => withPr(id, (pr) => p.openPullRequest(pr)),
    deleteBranch: (id) => withBranch(id, (b) => p.deleteBranch(b)),
  };
}
