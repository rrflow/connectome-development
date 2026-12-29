import type { ProjectBranch, ProjectBranches } from "./branch-calls.ts";

/** A commit id short enough to read: its first ten characters. */
export const shortCommit = (commit: string | null | undefined) => commit?.slice(0, 10) ?? "—";

export type Standing = "none" | "same" | "differs";

/** Where a local branch stands against the remote branch it follows. */
export function standing(branch: Pick<ProjectBranch, "upstream" | "at_upstream">): {
	kind: Standing;
	text: string;
} {
	if (!branch.upstream) return { kind: "none", text: "Follows no remote branch" };
	return branch.at_upstream
		? { kind: "same", text: `Same commit as ${branch.upstream}` }
		: { kind: "differs", text: `Differs from ${branch.upstream}` };
}

/** What the checkout points at, in one sentence. */
export function headText(branches: Pick<ProjectBranches, "repository" | "head">): string {
	if (!branches.repository) return "This project's folder is not a Git repository.";
	const head = branches.head;
	if (!head) return "The repository has no checkout.";
	if (head.branch && head.commit) return `On ${head.branch}, at ${shortCommit(head.commit)}.`;
	if (head.branch) return `On ${head.branch}, which has no commit yet.`;
	return `Not on a branch: at commit ${shortCommit(head.commit)}.`;
}

/** Whether a refusal says the feature is switched off in the engine. */
export const saysFeatureOff = (message: string) => /developer feature .+ is off/.test(message);
