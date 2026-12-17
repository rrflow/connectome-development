import { Alert, Button, Group, Loader, Stack, Table, Text } from "@mantine/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { schemaQueryKey } from "~/rrflow/client/schema-views";
import { doesText, runsOn, whenText } from "~/rrflow/functions/bindings";
import {
	bindFunction,
	functionsQueryKey,
	readFunctions,
	unbindFunction,
} from "~/rrflow/functions/calls";
import type { FunctionBinding } from "~/rrflow/functions/catalogue";
import { describeRrdError } from "~/rrflow/runtime";
import { RrdSessionClient } from "~/rrflow/session";
import { useConfirmation } from "~/shared/ui/confirm/ConfirmationProvider";
import { type BindingDraft, WriteFunctionDialog, type WritesOf } from "./WriteFunctionDialog";

export interface WriteFunctionsProps {
	/** The saved connection whose native session the calls go through. */
	profile: string;
	sessionKey: string;
	of: WritesOf;
}

/**
 * The functions that run on writes: those of one function, or those a write to
 * one table runs. Each change is the engine's next function catalogue.
 */
export function WriteFunctions({ profile, sessionKey, of }: WriteFunctionsProps) {
	const queries = useQueryClient();
	const key = functionsQueryKey(sessionKey);
	const catalogue = useQuery({
		queryKey: key,
		queryFn: () => readFunctions(profile),
		retry: false,
	});
	const schema = useQuery({
		queryKey: schemaQueryKey(sessionKey),
		queryFn: () => new RrdSessionClient(profile).schema(),
		retry: false,
	});
	/** The one whose dialog is open; `null` while a new one is made. */
	const [editing, setEditing] = useState<FunctionBinding | null>();
	const revision = catalogue.data?.revision ?? 0;
	const settled = {
		onSuccess: (next: Awaited<ReturnType<typeof readFunctions>>) => {
			queries.setQueryData(key, next);
			setEditing(undefined);
		},
		// A refusal usually means another change landed first; show what is there now.
		onError: () => void queries.invalidateQueries({ queryKey: key }),
	};
	const save = useMutation({
		mutationFn: (binding: BindingDraft) => bindFunction(profile, revision, binding),
		...settled,
	});
	const remove = useMutation({
		mutationFn: (id: string) => unbindFunction(profile, revision, id),
		...settled,
	});
	const confirmRemove = useConfirmation<FunctionBinding>({
		title: ({ function_id }) => `Stop running ${function_id} here?`,
		message: (binding) =>
			`${whenText(binding)}, ${binding.function_id} no longer runs. The function itself stays.`,
		dismissText: "Keep it",
		confirmText: "Stop running it",
		confirmProps: { color: "red" },
		onConfirm: ({ id }) => remove.mutate(id),
	});

	if (catalogue.isPending) return <Loader size="sm" />;
	if (catalogue.isError) {
		return <Alert color="red">{describeRrdError(catalogue.error)}</Alert>;
	}
	const { functions, bindings } = catalogue.data;
	const shown = bindings.filter((binding) =>
		"function" in of ? binding.function_id === of.function : runsOn(binding, of.table),
	);
	const open = (binding: FunctionBinding | null) => {
		save.reset();
		setEditing(binding);
	};

	return (
		<Stack gap="sm">
			{shown.length > 0 && (
				<Table>
					<Table.Tbody>
						{shown.map((binding) => (
							<Table.Tr
								key={binding.id}
								data-testid="write-function"
							>
								<Table.Td>
									<Text size="sm">
										{whenText(binding)},{" "}
										{"function" in of ? "" : `${binding.function_id} runs: `}
										{doesText(binding.event)}.
									</Text>
									<Text
										size="xs"
										c="dimmed"
									>
										{binding.id}
									</Text>
								</Table.Td>
								<Table.Td>
									<Group
										gap="xs"
										justify="flex-end"
										wrap="nowrap"
									>
										<Button
											size="compact-sm"
											variant="light"
											onClick={() => open(binding)}
										>
											Change
										</Button>
										<Button
											size="compact-sm"
											variant="subtle"
											color="red"
											loading={
												remove.isPending && remove.variables === binding.id
											}
											onClick={() => confirmRemove(binding)}
										>
											Stop running it
										</Button>
									</Group>
								</Table.Td>
							</Table.Tr>
						))}
					</Table.Tbody>
				</Table>
			)}
			{remove.isError && (
				<Alert color="red">Nothing changed. {describeRrdError(remove.error)}</Alert>
			)}
			<Group>
				<Button
					size="xs"
					variant="light"
					disabled={functions.length === 0}
					onClick={() => open(null)}
				>
					Run a function on writes
				</Button>
				{shown.length === 0 && (
					<Text
						size="sm"
						c="dimmed"
					>
						{functions.length === 0
							? "This project has no functions yet. Write one under Query, Functions."
							: "function" in of
								? "It runs only when it is called."
								: "No function runs when this table is written to."}
					</Text>
				)}
			</Group>
			<WriteFunctionDialog
				opened={editing !== undefined}
				of={of}
				stored={editing ?? undefined}
				functions={functions.map(({ id }) => id)}
				tables={schema.data?.tables ?? []}
				taken={bindings.map(({ id }) => id)}
				error={save.error}
				saving={save.isPending}
				onSave={(binding) => save.mutate(binding)}
				onClose={() => setEditing(undefined)}
			/>
		</Stack>
	);
}
