import type { ProjectBranch, ProjectBranches } from "./developer";

/** A feature's key as a person reads it: `Project branches`. */
export function featureName(key: string): string {
	const words = key.replaceAll("-", " ");
	return words.charAt(0).toUpperCase() + words.slice(1);
}

/** How far along a feature is, in a word and a sentence. */
export function phaseText(phase: string): { label: string; meaning: string } {
	switch (phase) {
		case "experimental":
			return { label: "Experimental", meaning: "Still being built. It may change or go." };
		case "preview":
			return { label: "Preview", meaning: "Works, and is being tried before it is kept." };
		default:
			return { label: "General", meaning: "Finished. On for everyone unless turned off." };
	}
}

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
