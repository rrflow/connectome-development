import { Alert, Button, Group, Stack, Text } from "@mantine/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { describeRrdError } from "~/rrflow/runtime";
import { type AccessChangeResult, applyAccess, previewAccess } from "../services/access";
import type { AccessChange } from "../services/changes";
import type { RrdAccess } from "../services/snapshot";

export interface AccessTarget {
	/** The native session the engine calls go through. */
	profile: string;
	/** The query the stored access is kept under. */
	queryKey: readonly unknown[];
	/** The revision the changes are made from. */
	revision: number;
}

interface AccessChangeBarProps {
	target: AccessTarget;
	changes: AccessChange[];
	/** Why the changes cannot be asked for yet, or null. */
	problem: string | null;
	/** What the engine's preview means, in a sentence. */
	describe: (after: RrdAccess) => string;
	/** Called with the engine's answer; any key it issued is in `issued`. */
	onApplied: (result: AccessChangeResult) => void;
	/**
	 * A request the native layer builds itself, used in place of `changes`:
	 * a password is turned into its verifier there and never sent from here
	 * as a change. `key` says when the request is a different one.
	 */
	run?: {
		key: string;
		preview: () => Promise<AccessChangeResult>;
		apply: () => Promise<AccessChangeResult>;
	};
}

/**
 * Asks the engine what a set of changes would leave, shows its answer, and
 * only then offers to store it. The engine's refusals are shown in its words.
 */
export function AccessChangeBar({
	target,
	changes,
	problem,
	describe,
	onApplied,
	run,
}: AccessChangeBarProps) {
	const queries = useQueryClient();
	const preview = useMutation({
		mutationFn: () =>
			run ? run.preview() : previewAccess(target.profile, target.revision, changes),
	});
	const apply = useMutation({
		mutationFn: () =>
			run ? run.apply() : applyAccess(target.profile, target.revision, changes),
		onSuccess: (result) => {
			queries.setQueryData(target.queryKey, result.access);
			onApplied(result);
		},
	});
	const asked = run ? run.key : JSON.stringify(changes);
	// A preview answers one exact request; a different request needs its own.
	// biome-ignore lint/correctness/useExhaustiveDependencies: reset when the request changes
	useEffect(() => {
		preview.reset();
		apply.reset();
	}, [asked, target.revision]);

	const failed = preview.error ?? apply.error;
	return (
		<Stack gap="xs">
			{problem && (
				<Text
					fz="sm"
					c="slate"
				>
					{problem}
				</Text>
			)}
			{failed && (
				<Alert
					color="red"
					title="The engine refused the change"
				>
					{describeRrdError(failed)}
				</Alert>
			)}
			{preview.data && !apply.isSuccess && (
				<Alert
					color="yellow"
					title={`Not stored yet. Applying makes this revision ${preview.data.access.revision}.`}
				>
					{describe(preview.data.access)}
				</Alert>
			)}
			<Group gap="xs">
				<Button
					variant="light"
					disabled={(!run && changes.length === 0) || problem !== null}
					loading={preview.isPending}
					onClick={() => preview.mutate()}
				>
					Preview change
				</Button>
				<Button
					disabled={!preview.data || apply.isSuccess}
					loading={apply.isPending}
					onClick={() => apply.mutate()}
				>
					Apply change
				</Button>
			</Group>
		</Stack>
	);
}
