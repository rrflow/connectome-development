import {
	Alert,
	Badge,
	Box,
	Button,
	Group,
	Loader,
	NavLink,
	ScrollArea,
	Stack,
	Text,
	TextInput,
} from "@mantine/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { describeRrdError } from "~/rrflow/runtime";
import { formatCount } from "~/shared/lib/format";
import { Section } from "~/shared/ui/Section";
import {
	copyName,
	definitionFile,
	draftChanged,
	draftOf,
	type FunctionDraft,
	functionIdError,
	matchingFunctions,
	newDraft,
	type RrdFunctions,
	RUNTIME_LABEL,
	shapeTextChanged,
} from "../services/drafts";
import { readFunctions, removeFunction, saveFunction } from "../services/functions";
import { NameDialog, RemoveDialog } from "./FunctionDialogs";
import { draftProblem, FunctionEditor, shapesOf } from "./FunctionEditor";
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
	const key = useMemo(() => ["rrd-functions", sessionKey], [sessionKey]);
	const catalogue = useQuery({
		queryKey: key,
		queryFn: () => readFunctions(profile),
		enabled: hasSession,
		retry: false,
	});
	const [search, setSearch] = useState("");
	const [draft, setDraft] = useState<FunctionDraft | null>(null);
	const [openedFrom, setOpenedFrom] = useState<string | null>(null);
	const [shapes, setShapes] = useState({ input: "", output: "" });
	const [naming, setNaming] = useState<string | null>(null);
	const [removing, setRemoving] = useState(false);

	const data = catalogue.data;
	const functions = data?.functions ?? [];
	const taken = functions.map((entry) => entry.id);
	const stored = functions.find((entry) => entry.id === openedFrom);
	const shown = matchingFunctions(functions, search);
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
	const problem = draft ? draftProblem(draft, shapes, maxSourceBytes) : undefined;
	const changed = draft
		? draftChanged(draft, stored) ||
			shapeTextChanged(shapes.input, stored?.input_shape) ||
			shapeTextChanged(shapes.output, stored?.output_shape)
		: false;
	const locked = Boolean(stored && (stored.source === null || stored.bound_by.length > 0));
	const full = functions.length >= data.max_functions;

	return (
		<Group
			align="flex-start"
			wrap="nowrap"
			gap="xl"
		>
			<Stack
				w={280}
				gap="sm"
			>
				<Group justify="space-between">
					<Text fw={700}>
						Functions{" "}
						<Badge
							variant="light"
							data-testid="function-count"
						>
							{formatCount(functions.length)}
						</Badge>
					</Text>
					<Button
						variant="subtle"
						size="compact-sm"
						loading={catalogue.isFetching}
						onClick={() => catalogue.refetch()}
					>
						Refresh
					</Button>
				</Group>
				<TextInput
					aria-label="Search functions"
					placeholder="Search functions"
					value={search}
					onChange={(event) => setSearch(event.currentTarget.value)}
				/>
				<ScrollArea.Autosize mah={420}>
					{shown.map((entry) => (
						<NavLink
							key={entry.id}
							label={entry.id}
							description={`${RUNTIME_LABEL[entry.runtime]}, revision ${entry.revision}`}
							active={entry.id === openedFrom}
							onClick={() => open(draftOf(entry), entry.id)}
						/>
					))}
					{shown.length === 0 && (
						<Text
							fz="sm"
							c="slate"
							p="xs"
						>
							{functions.length === 0
								? "This project has no functions yet."
								: "No function has that name."}
						</Text>
					)}
				</ScrollArea.Autosize>
				<Button
					disabled={full}
					onClick={() => setNaming("")}
				>
					New function
				</Button>
				<Text
					fz="xs"
					c="slate"
				>
					Catalogue revision {data.revision}. The engine holds up to{" "}
					{formatCount(data.max_functions)} functions.
				</Text>
			</Stack>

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
											disabled={stored.bound_by.length > 0}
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
