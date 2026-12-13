import {
	Alert,
	Badge,
	Box,
	Button,
	Code,
	Group,
	Loader,
	NavLink,
	ScrollArea,
	Stack,
	Text,
	Textarea,
	TextInput,
} from "@mantine/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { storedParameterNamesKey } from "~/rrflow/client/query-parameters";
import { describeRrdError } from "~/rrflow/runtime";
import { formatCount } from "~/shared/lib/format";
import { Section } from "~/shared/ui/Section";
import {
	copyName,
	draftChanged,
	draftOf,
	dropStatement,
	matchingParameters,
	PARAMETERS_QUERY,
	type ParameterDraft,
	type ParameterRow,
	parameterNameError,
	parameterStatement,
	parametersOf,
	program,
	VALUE_EXAMPLES,
	valueTextProblem,
} from "../services/parameters";
import { NameDialog, RemoveDialog } from "./ParameterDialogs";

export interface ParametersWorkspace {
	sessionKey: string;
	hasSession: boolean;
	/** Runs one rrflowQL query on this project's engine. */
	query: (text: string) => Promise<{ rows: ParameterRow[] }>;
	/** Runs one transaction program; it commits or cancels in the one call. */
	program: (text: string) => Promise<{ canonical_program: string; state: string }>;
}

/**
 * The project's stored parameters: named values the engine keeps with the
 * schema, which any query reads as `$name`. This view lists them, writes,
 * copies and removes one. Every change is a schema statement the engine reads
 * and checks; "Check" sends it in a program that cancels, so nothing is
 * written, and "Save" in one that commits.
 */
export function ParametersView({ workspace }: { workspace: ParametersWorkspace }) {
	const { sessionKey, hasSession } = workspace;
	const queries = useQueryClient();
	const key = useMemo(() => ["rrd-parameters", sessionKey], [sessionKey]);
	const list = useQuery({
		queryKey: key,
		queryFn: async () => parametersOf((await workspace.query(PARAMETERS_QUERY)).rows),
		enabled: hasSession,
		retry: false,
	});
	const [search, setSearch] = useState("");
	const [draft, setDraft] = useState<ParameterDraft | null>(null);
	/** The stored parameter the draft edits; null for a new one. */
	const [openedFrom, setOpenedFrom] = useState<string | null>(null);
	const [naming, setNaming] = useState<{ name: string; from: ParameterDraft | null } | null>(
		null,
	);
	const [removing, setRemoving] = useState(false);
	const [copied, setCopied] = useState(false);

	const parameters = list.data ?? [];
	const taken = parameters.map((parameter) => parameter.name);
	const stored = parameters.find((parameter) => parameter.name === openedFrom);
	const shown = matchingParameters(parameters, search);

	const check = useMutation({
		mutationFn: (next: ParameterDraft) =>
			workspace.program(program(parameterStatement(next), false)),
	});
	const save = useMutation({
		mutationFn: (next: ParameterDraft) =>
			workspace.program(program(parameterStatement(next), true)),
		onSuccess: async (_result, sent) => {
			await queries.invalidateQueries({ queryKey: key });
			await queries.invalidateQueries({ queryKey: storedParameterNamesKey(sessionKey) });
			setOpenedFrom(sent.name);
			check.reset();
		},
	});
	const remove = useMutation({
		mutationFn: (name: string) => workspace.program(program(dropStatement(name), true)),
		onSuccess: async () => {
			await queries.invalidateQueries({ queryKey: key });
			await queries.invalidateQueries({ queryKey: storedParameterNamesKey(sessionKey) });
			setRemoving(false);
			setDraft(null);
			setOpenedFrom(null);
		},
	});
	const open = (next: ParameterDraft, from: string | null) => {
		setDraft(next);
		setOpenedFrom(from);
		setCopied(false);
		check.reset();
		save.reset();
		remove.reset();
	};

	if (!hasSession) {
		return <Alert title="No session">Open this project's engine to see its parameters.</Alert>;
	}
	if (list.isLoading) return <Loader />;
	if (list.isError) {
		return (
			<Alert
				color="red"
				title="The parameters could not be read"
			>
				{describeRrdError(list.error)}
			</Alert>
		);
	}

	const nameError = naming ? parameterNameError(naming.name, taken) : undefined;
	const problem = draft ? valueTextProblem(draft.valueText) : undefined;
	const changed = draft ? draftChanged(draft, stored) : false;
	const busy = check.isPending || save.isPending || remove.isPending;
	const failure = save.error ?? check.error;

	return (
		<Section
			title="Parameters"
			description="Named values this project's engine keeps with its schema. Any query reads one as $name; a value sent with a query wins for that query."
			rightSection={
				<Group gap="xs">
					<Badge
						variant="light"
						data-testid="parameter-count"
					>
						{formatCount(parameters.length)}
					</Badge>
					<Button
						variant="default"
						size="xs"
						loading={list.isFetching}
						onClick={() => list.refetch()}
					>
						Refresh
					</Button>
					<Button
						size="xs"
						onClick={() => setNaming({ name: "", from: null })}
					>
						New parameter
					</Button>
				</Group>
			}
		>
			<Group
				align="flex-start"
				wrap="nowrap"
				mt="md"
			>
				<Stack
					w={260}
					gap="xs"
				>
					<TextInput
						aria-label="Search parameters"
						placeholder="Search by name or description"
						value={search}
						onChange={(event) => setSearch(event.currentTarget.value)}
					/>
					<ScrollArea.Autosize mah={480}>
						{parameters.length === 0 ? (
							<Text
								c="dimmed"
								fz="sm"
							>
								This project has no stored parameter yet.
							</Text>
						) : shown.length === 0 ? (
							<Text
								c="dimmed"
								fz="sm"
							>
								No parameter matches that.
							</Text>
						) : (
							shown.map((parameter) => (
								<NavLink
									key={parameter.name}
									active={parameter.name === openedFrom}
									label={`$${parameter.name}`}
									description={parameter.description || parameter.valueType}
									onClick={() => open(draftOf(parameter), parameter.name)}
								/>
							))
						)}
					</ScrollArea.Autosize>
				</Stack>
				<Box flex={1}>
					{!draft ? (
						<Text c="dimmed">Choose a parameter, or make a new one.</Text>
					) : (
						<Stack gap="sm">
							<Group gap="xs">
								<Text
									fw={700}
									data-testid="parameter-name"
								>
									${draft.name}
								</Text>
								<Badge variant="outline">
									{stored ? stored.valueType : "not saved yet"}
								</Badge>
								<Button
									variant="subtle"
									size="compact-xs"
									onClick={async () => {
										await navigator.clipboard.writeText(`$${draft.name}`);
										setCopied(true);
									}}
								>
									{copied ? "Copied" : "Copy $name"}
								</Button>
							</Group>
							<Textarea
								label="Value"
								description="Written as the engine's schema statement writes it."
								autosize
								minRows={2}
								maxRows={12}
								styles={{
									input: { fontFamily: "var(--mantine-font-family-monospace)" },
								}}
								value={draft.valueText}
								error={draft.valueText === "" ? undefined : problem}
								onChange={(event) => {
									setDraft({ ...draft, valueText: event.currentTarget.value });
									check.reset();
									save.reset();
								}}
							/>
							<Text
								fz="xs"
								c="dimmed"
							>
								{VALUE_EXAMPLES.map(([example, meaning]) => (
									<span key={example}>
										<Code>{example}</Code>
										{meaning ? ` ${meaning}` : ""}
										{"  "}
									</span>
								))}
							</Text>
							<TextInput
								label="Description"
								placeholder="What this value is for"
								value={draft.description}
								onChange={(event) => {
									setDraft({ ...draft, description: event.currentTarget.value });
									check.reset();
									save.reset();
								}}
							/>
							{failure ? (
								<Alert
									color="red"
									title="The engine refused this"
								>
									{describeRrdError(failure)}
								</Alert>
							) : check.isSuccess ? (
								<Alert
									color="teal"
									title="The engine reads this statement"
								>
									<Code block>{check.data.canonical_program}</Code>
									Nothing was written. Save to keep it.
								</Alert>
							) : save.isSuccess ? (
								<Alert
									color="teal"
									title="Saved"
								>
									Every query now reads ${draft.name} as this value.
								</Alert>
							) : null}
							<Group gap="xs">
								<Button
									variant="default"
									disabled={Boolean(problem) || busy}
									loading={check.isPending}
									onClick={() => check.mutate(draft)}
								>
									Check
								</Button>
								<Button
									disabled={Boolean(problem) || !changed || busy}
									loading={save.isPending}
									onClick={() => save.mutate(draft)}
								>
									{stored ? "Save changes" : "Save"}
								</Button>
								<Button
									variant="default"
									disabled={!stored || !changed || busy}
									onClick={() => stored && open(draftOf(stored), stored.name)}
								>
									Revert
								</Button>
								<Button
									variant="default"
									disabled={busy}
									onClick={() =>
										setNaming({
											name: copyName(draft.name, taken),
											from: draft,
										})
									}
								>
									Duplicate
								</Button>
								<Button
									color="red"
									variant="light"
									disabled={!stored || busy}
									onClick={() => setRemoving(true)}
								>
									Remove
								</Button>
							</Group>
						</Stack>
					)}
				</Box>
			</Group>
			<NameDialog
				naming={naming}
				error={nameError}
				onChange={setNaming}
				onCreate={(next) => {
					open(
						{
							name: next.name,
							valueText: next.from?.valueText ?? "",
							description: next.from?.description ?? "",
						},
						null,
					);
					setNaming(null);
				}}
			/>
			<RemoveDialog
				name={removing ? openedFrom : null}
				error={remove.isError ? describeRrdError(remove.error) : undefined}
				pending={remove.isPending}
				onKeep={() => setRemoving(false)}
				onRemove={(name) => remove.mutate(name)}
			/>
		</Section>
	);
}
