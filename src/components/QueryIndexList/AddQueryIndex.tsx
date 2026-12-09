import {
	Alert,
	Button,
	Checkbox,
	Code,
	Group,
	MultiSelect,
	Paper,
	SegmentedControl,
	Stack,
	Text,
	TextInput,
} from "@mantine/core";
import { useMutation } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import { CodeInput } from "~/components/Inputs";
import {
	type DesignedIndexKind,
	type IndexDraft,
	indexableFields,
	indexDefinitionText,
	suggestedIndexName,
} from "~/rrflow/client/query-indexes";
import { describeRrdError } from "~/rrflow/runtime";
import type {
	RrdQueryIndexEnsuredView,
	RrdQueryIndexEnsureRequest,
	RrdSchemaView,
} from "~/rrflow/session";

const KINDS: { value: DesignedIndexKind; label: string }[] = [
	{ value: "scalar", label: "Lookup" },
	{ value: "bm25", label: "Full text" },
	{ value: "count", label: "Count" },
];

export interface AddQueryIndexProps {
	table: RrdSchemaView["tables"][number];
	/** The rrflowQL row family the table is read through. */
	family: string;
	onAdd: (request: RrdQueryIndexEnsureRequest) => Promise<RrdQueryIndexEnsuredView>;
	onClose: () => void;
}

/**
 * Defines a query index over one table. The form writes the definition in the
 * engine's canonical form; the definition stays editable, and the engine
 * checks it, builds the index, or refuses it in its own words.
 */
export function AddQueryIndex({ table, family, onAdd, onClose }: AddQueryIndexProps) {
	const fields = useMemo(() => indexableFields(table.properties), [table.properties]);
	const [validAt] = useState(() => Date.now());
	const [draft, setDraft] = useState<IndexDraft>({
		kind: "scalar",
		fields: fields.slice(0, 1),
		where: "",
	});
	const [unique, setUnique] = useState(false);
	const [named, setNamed] = useState<string | null>(null);
	const [written, setWritten] = useState<string | null>(null);
	const generated = indexDefinitionText(family, table.name, draft, validAt);
	const definition = written ?? generated;
	// The editor keeps the handler it mounted with, so it reads the form's
	// current definition through a ref: text equal to it is not an edit.
	const current = useRef(generated);
	current.current = generated;
	const edit = useRef((text: string) => setWritten(text === current.current ? null : text));
	const name = named ?? suggestedIndexName(table.name, draft);
	const change = (next: Partial<IndexDraft>) => {
		setDraft({ ...draft, ...next });
		setWritten(null);
	};
	const ensure = useMutation({ mutationFn: onAdd });
	const blocked = !name.trim() || (draft.kind !== "count" && draft.fields.length === 0);

	return (
		<Paper
			withBorder
			p="sm"
		>
			<Stack gap="xs">
				<Text fw={600}>Add a query index over {table.name}</Text>
				<SegmentedControl
					data={KINDS}
					value={draft.kind}
					onChange={(kind) => change({ kind: kind as DesignedIndexKind })}
				/>
				{draft.kind !== "count" && (
					<MultiSelect
						label="Covers"
						data={fields}
						value={draft.fields}
						onChange={(chosen) => change({ fields: chosen })}
						placeholder={
							fields.length === 0 ? "This table declares no fields" : "Fields"
						}
					/>
				)}
				<TextInput
					label="Only rows where (optional)"
					placeholder='status = "open"'
					value={draft.where}
					onChange={(event) => change({ where: event.currentTarget.value })}
				/>
				{draft.kind === "scalar" && (
					<Checkbox
						label="Unique: refuse a write that repeats a covered value"
						checked={unique}
						onChange={(event) => setUnique(event.currentTarget.checked)}
					/>
				)}
				<TextInput
					label="Index name"
					value={name}
					onChange={(event) => setNamed(event.currentTarget.value)}
				/>
				<Stack gap={4}>
					<Text
						size="sm"
						fw={500}
					>
						Definition
					</Text>
					<CodeInput
						value={definition}
						onChange={edit.current}
					/>
					{written !== null && (
						<Group justify="flex-end">
							<Button
								size="xs"
								variant="subtle"
								onClick={() => setWritten(null)}
							>
								Use the form's definition
							</Button>
						</Group>
					)}
					{draft.kind === "bm25" && (
						<Text
							size="xs"
							c="slate"
						>
							Full text uses the engine's default analysis: lowercase, letters and
							digits, 1 to 40 characters, no stemming, BM25 k1 1.2 and b 0.75. Search
							it with <Code>WHERE field MATCH "words"</Code>.
						</Text>
					)}
				</Stack>
				{ensure.isError && <Alert color="red">{describeRrdError(ensure.error)}</Alert>}
				{ensure.isSuccess && (
					<Alert color="green">
						{ensure.data.index.index_id} is {ensure.data.index.state} at generation{" "}
						{ensure.data.index.generation}, holding{" "}
						{ensure.data.index.artifact_rows ?? 0} rows.
					</Alert>
				)}
				<Group justify="flex-end">
					<Button
						variant="default"
						onClick={onClose}
					>
						Close
					</Button>
					<Button
						disabled={blocked}
						loading={ensure.isPending}
						onClick={() =>
							ensure.mutate({
								index_id: name.trim(),
								definition_query: definition,
								kind: draft.kind,
								unique: draft.kind === "scalar" && unique,
							})
						}
					>
						Add index
					</Button>
				</Group>
			</Stack>
		</Paper>
	);
}
