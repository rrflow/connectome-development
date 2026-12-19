import { Alert, Badge, Box, Button, Group, Loader, Stack, Text } from "@mantine/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
	functionsQueryKey,
	readFunctions,
	removeFunction,
	saveFunction,
} from "~/rrflow/functions/calls";
import type { FunctionDraft, RrdFunctions } from "~/rrflow/functions/catalogue";
import { describeRrdError } from "~/rrflow/runtime";
import { Section } from "~/shared/ui/Section";
import { WriteFunctions } from "~/shared/ui/writes/WriteFunctions";
import {
	copyName,
	definitionFile,
	draftChanged,
	draftOf,
	functionIdError,
	newDraft,
	shapeTextChanged,
} from "../services/drafts";
import { NameDialog, RemoveDialog } from "./FunctionDialogs";
import { draftProblem, FunctionEditor, shapesOf } from "./FunctionEditor";
import { FunctionList } from "./FunctionList";
import { FunctionRun } from "./FunctionRun";

export interface FunctionsWorkspace {
	/** The native session the engine calls go through. */
	profile: string;
	sessionKey: string;
	hasSession: boolean;
}

function download(name: string, text: string) {
	const link = document.createElement("a");
	link.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
	link.download = name;
	link.click();
	URL.revokeObjectURL(link.href);
}

/**
 * The project's functions: sandboxed programs with a typed input and output,
 * kept by the engine in one catalogue. This view lists them, writes, copies and
 * removes one, and runs one on an input. Every change is the engine's next
 * catalogue revision; the engine refuses one made from a revision that is no
 * longer current, and the view then reads again.
 */
export function FunctionsView({ workspace }: { workspace: FunctionsWorkspace }) {
	const { profile, sessionKey, hasSession } = workspace;
	const queries = useQueryClient();
	const key = useMemo(() => functionsQueryKey(sessionKey), [sessionKey]);
	const catalogue = useQuery({
		queryKey: key,
		queryFn: () => readFunctions(profile),
		enabled: hasSession,
		retry: false,
	});
	const [draft, setDraft] = useState<FunctionDraft | null>(null);
	const [openedFrom, setOpenedFrom] = useState<string | null>(null);
	const [shapes, setShapes] = useState({ input: "", output: "" });
	const [naming, setNaming] = useState<string | null>(null);
	const [removing, setRemoving] = useState(false);

	const data = catalogue.data;
	const functions = data?.functions ?? [];
	const taken = functions.map((entry) => entry.id);
	const stored = functions.find((entry) => entry.id === openedFrom);
	const maxSourceBytes =
		data?.runtimes.find((runtime) => runtime.runtime === "java_script_es2020")
			?.max_artifact_bytes ?? 0;

	const open = (next: FunctionDraft, from: string | null) => {
		setDraft(next);
		setOpenedFrom(from);
		setShapes(shapesOf(next));
		save.reset();
		remove.reset();
	};
	const accept = (next: RrdFunctions, id: string | null) => {
		queries.setQueryData(key, next);
		const entry = next.functions.find((candidate) => candidate.id === id);
		if (entry) {
			setDraft(draftOf(entry));
			setOpenedFrom(entry.id);
			setShapes(shapesOf(draftOf(entry)));
		} else {
			setDraft(null);
			setOpenedFrom(null);
		}
	};
	const save = useMutation({
		mutationFn: (next: FunctionDraft) => saveFunction(profile, data?.revision ?? 0, next),
		onSuccess: (next, sent) => accept(next, sent.id),
		// A refusal usually means another change landed first; show what is there now.
		onError: () => queries.invalidateQueries({ queryKey: key }),
	});
	const remove = useMutation({
		mutationFn: (id: string) => removeFunction(profile, data?.revision ?? 0, id),
		onSuccess: (next) => {
			setRemoving(false);
			accept(next, null);
		},
		onError: () => queries.invalidateQueries({ queryKey: key }),
	});

	if (!hasSession) {
		return <Alert title="No session">Open this project's engine to see its functions.</Alert>;
	}
	if (catalogue.isLoading) {
		return <Loader />;
	}
	if (catalogue.isError || !data) {
		return (
			<Alert
				color="red"
				title="The functions could not be read"
			>
				{describeRrdError(catalogue.error)}
			</Alert>
		);
	}

	const nameError = naming === null ? undefined : functionIdError(naming, taken);
	const problem = draft
		? draftProblem(draft, shapes, maxSourceBytes, data.max_description_bytes)
		: undefined;
	const changed = draft
		? draftChanged(draft, stored) ||
			shapeTextChanged(shapes.input, stored?.input_shape) ||
			shapeTextChanged(shapes.output, stored?.output_shape)
		: false;
	const locked = Boolean(stored && stored.source === null);
	const onWrites = data.bindings.some((binding) => binding.function_id === stored?.id);
	const full = functions.length >= data.max_functions;

	return (
		<Group
			align="flex-start"
			wrap="nowrap"
			gap="xl"
		>
			<FunctionList
				data={data}
				opened={openedFrom}
				reading={catalogue.isFetching}
				onRefresh={() => catalogue.refetch()}
				onOpen={(entry) => open(draftOf(entry), entry.id)}
				onNew={() => setNaming("")}
			/>

			<Box
				flex={1}
				miw={0}
			>
				{!draft ? (
					<Section
						title="Functions"
						description="A function is a small program the engine runs in a sandbox, with a typed input and output. Choose one, or write a new one."
					/>
				) : (
					<Stack gap="xl">
						<Group justify="space-between">
							<Text
								fw={700}
								fz={20}
								data-testid="function-name"
							>
								{draft.id}
								{!stored && (
									<Badge
										ml="sm"
										color="orange"
										variant="light"
									>
										not saved
									</Badge>
								)}
							</Text>
							<Group gap="xs">
								<Button
									variant="subtle"
									size="compact-sm"
									onClick={() => navigator.clipboard.writeText(draft.id)}
								>
									Copy name
								</Button>
								{stored && (
									<>
										<Button
											variant="subtle"
											size="compact-sm"
											onClick={() => {
												const file = definitionFile(stored);
												download(file.name, file.text);
											}}
										>
											Download
										</Button>
										<Button
											variant="subtle"
											size="compact-sm"
											disabled={stored.source === null || full}
											onClick={() =>
												open(
													draftOf(stored, copyName(stored.id, taken)),
													null,
												)
											}
										>
											Duplicate
										</Button>
										<Button
											variant="subtle"
											size="compact-sm"
											color="red"
											disabled={onWrites}
											title={
												onWrites
													? "It runs on writes. Stop that first."
													: undefined
											}
											onClick={() => setRemoving(true)}
										>
											Remove
										</Button>
									</>
								)}
							</Group>
						</Group>
						<FunctionEditor
							draft={draft}
							stored={stored}
							shapes={shapes}
							onShapes={setShapes}
							onDraft={setDraft}
							maxSourceBytes={maxSourceBytes}
							maxDescriptionBytes={data.max_description_bytes}
						/>
						{!locked && (
							<Group>
								<Button
									disabled={!changed || Boolean(problem)}
									loading={save.isPending}
									onClick={() => save.mutate(draft)}
								>
									{stored ? "Save changes" : "Save function"}
								</Button>
								<Button
									variant="default"
									disabled={!changed}
									onClick={() =>
										stored
											? open(draftOf(stored), stored.id)
											: open(draft, null)
									}
								>
									Revert
								</Button>
								{problem && (
									<Text
										fz="sm"
										c="red"
									>
										{problem}
									</Text>
								)}
							</Group>
						)}
						{save.isError && (
							<Alert
								color="red"
								title="The engine did not accept this function"
							>
								{describeRrdError(save.error)}
							</Alert>
						)}
						{stored && (
							<Section
								title="Runs on writes"
								description="The engine can run this function before it commits a kind of write: to decide whether that may happen, or to write an event with it. A change saved here is what runs from then on."
							>
								<WriteFunctions
									key={stored.id}
									profile={profile}
									sessionKey={sessionKey}
									of={{ function: stored.id }}
								/>
							</Section>
						)}
						{stored && (
							<Section
								title="Run"
								description="Runs the saved function once in the engine and shows what it gave."
							>
								<FunctionRun
									key={stored.definition_sha256}
									profile={profile}
									id={stored.id}
									unsaved={changed}
								/>
							</Section>
						)}
					</Stack>
				)}
			</Box>

			<NameDialog
				name={naming}
				error={nameError}
				onName={setNaming}
				onCreate={(name) => {
					open(newDraft(name, data.new_function_limits), null);
					setNaming(null);
				}}
			/>
			<RemoveDialog
				id={removing ? (stored?.id ?? null) : null}
				error={remove.isError ? describeRrdError(remove.error) : undefined}
				pending={remove.isPending}
				onClose={() => setRemoving(false)}
				onRemove={(id) => remove.mutate(id)}
			/>
		</Group>
	);
}
