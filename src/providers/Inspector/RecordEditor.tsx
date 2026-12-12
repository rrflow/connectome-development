import { json, jsonParseLinter } from "@codemirror/lang-json";
import { linter } from "@codemirror/lint";
import { Alert, Badge, Box, Button, Drawer, Group, Stack, Text } from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { ActionButton } from "~/components/ActionButton";
import { CodeEditor } from "~/components/CodeEditor";
import { DrawerResizer } from "~/components/DrawerResizer";
import { Icon } from "~/components/Icon";
import { Label } from "~/components/Label";
import { PrimaryTitle } from "~/components/PrimaryTitle";
import { Spacer } from "~/components/Spacer";
import { useSetting } from "~/hooks/app/config";
import {
	BUILT_IN_FIELDS,
	contentsProblem,
	declaredProperties,
	editableProperties,
	generateId,
	putRecord,
	putRelation,
	relationEnds,
	type TableDeclaration,
	typedProperties,
	writeFamily,
} from "~/rrflow/client/mutations";
import { referenceQuery } from "~/rrflow/client/references";
import { isCanonicalId, parseReferenceKey, reference, ValueError } from "~/rrflow/model";
import type { RrdSessionClient } from "~/rrflow/session";
import { iconClose, iconEdit, iconPlus, iconWarning } from "~/shared/assets/icons";
import { ChangePreview } from "~/shared/ui/change/ChangePreview";
import { useChange } from "~/shared/ui/change/useChange";
import { RecordTargetFields } from "./RecordTargetFields";
import { useInspector } from "./store";

const EMPTY_BODY = "{\n    \n}";
/** How long after the last keystroke the contents are checked against the schema. */
const CHECK_AFTER_MS = 250;

/** The JSON text of a record's properties, without the fields the engine gives every row. */
function bodyOf(content: Record<string, unknown> | null, built: readonly string[]): string {
	if (!content) return EMPTY_BODY;
	const skip = new Set(built);
	const kept = Object.fromEntries(Object.entries(content).filter(([name]) => !skip.has(name)));
	return JSON.stringify(kept, null, 4);
}

function parseBody(text: string): Record<string, unknown> | null {
	try {
		const parsed = JSON.parse(text);
		return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
			? parsed
			: null;
	} catch {
		return null;
	}
}

export interface RecordEditorProps {
	client: RrdSessionClient;
	sessionKey: string;
	tables: TableDeclaration[];
}

/**
 * Writes one record or relation: a new one, a copy, or a new version of an
 * existing one. The contents are JSON, typed by the schema's declarations; the
 * engine previews the write, and nothing is written until it is committed.
 */
export function RecordEditor({ client, sessionKey, tables }: RecordEditorProps) {
	const editor = useInspector((state) => state.editor);
	const close = useInspector((state) => state.closeEditor);
	const writable = useMemo(
		() => tables.filter((table) => writeFamily(table.model) !== null),
		[tables],
	);
	const editing = editor?.mode === "edit" ? editor.reference : null;
	const [lineNumbers] = useSetting("appearance", "inspectorLineNumbers");
	const [table, setTable] = useState("");
	const [id, setId] = useState("");
	const [from, setFrom] = useState("");
	const [to, setTo] = useState("");
	const [body, setBody] = useState(EMPTY_BODY);
	const [stored, setStored] = useState(EMPTY_BODY);
	const [width, setWidth] = useState(650);
	const change = useChange(client);

	const current = useQuery({
		queryKey: [
			"inspector-record",
			sessionKey,
			editing ? `${editing.family}:${editing.kind}:${editing.id}` : "",
		],
		enabled: editing !== null,
		queryFn: () => {
			if (!editing) throw new Error("no record is being edited");
			return client.query(referenceQuery(editing));
		},
	});
	const row = current.data?.rows[0];
	const declaration = tables.find((entry) => entry.name === table);
	const family = declaration ? writeFamily(declaration.model) : null;

	// Fill the form each time the editor opens on something new. This runs
	// before the browser paints: as a passive effect it ran after the form was
	// already on screen, so anything typed in that gap (an id, on a slow
	// machine) was wiped by the reset and the record got a generated id.
	// biome-ignore lint/correctness/useExhaustiveDependencies: refills only when the editor opens on a new target
	useLayoutEffect(() => {
		change.discard();
		if (!editor) return;
		if (editor.mode === "create") {
			const chosen = editor.table ?? writable[0]?.name ?? "";
			const chosenFamily = writeFamily(
				tables.find((entry) => entry.name === chosen)?.model ?? "",
			);
			const text = bodyOf(editor.content, BUILT_IN_FIELDS[chosenFamily ?? "relation"]);
			setTable(chosen);
			setId("");
			setFrom("");
			setTo("");
			setBody(text);
			setStored(text);
		} else {
			setTable(editor.reference.kind);
			setId(editor.reference.id);
		}
	}, [editor]);

	// An existing record's contents arrive with its read.
	useEffect(() => {
		if (!editing || !row || !family) return;
		const text = JSON.stringify(editableProperties(row, family), null, 4);
		setBody(text);
		setStored(text);
		setFrom(row.values.from_kind ? `${row.values.from_kind}:${row.values.from_id}` : "");
		setTo(row.values.to_kind ? `${row.values.to_kind}:${row.values.to_id}` : "");
	}, [editing, row, family]);

	const extensions = useMemo(() => [json(), linter(jsonParseLinter())], []);
	const parsed = parseBody(body);
	const idValid = id === "" || isCanonicalId(id);
	const ends = relationEnds(declaration);
	const endsValid =
		family !== "relation" ||
		(parseReferenceKey(from) !== null && parseReferenceKey(to) !== null);
	// The schema's rules, checked a moment after typing stops, as the engine would.
	const [settled] = useDebouncedValue(body, CHECK_AFTER_MS);
	const checking = settled !== body;
	const settledParsed = useMemo(() => parseBody(settled), [settled]);
	const problem =
		settledParsed && family
			? contentsProblem(settledParsed, declaration, family, row?.typed)
			: null;
	const ready =
		parsed !== null && family !== null && idValid && endsValid && !checking && problem === null;
	const noun = family === "relation" ? "relation" : "record";

	const edit = (next: string) => {
		setBody(next);
		if (change.preview || change.error) change.discard();
	};

	const preview = () => {
		if (!parsed || !family || !declaration) return;
		try {
			const recordId = id || generateId();
			const target = reference(table, recordId);
			const properties = typedProperties(
				parsed,
				declaredProperties(declaration, family),
				row?.typed,
			);
			const now = Date.now();
			const mutation =
				family === "relation"
					? putRelation(
							target,
							reference(...splitKey(from)),
							reference(...splitKey(to)),
							properties,
							now,
						)
					: putRecord(target, properties, now);
			if (!id) setId(recordId);
			change.propose([mutation]);
		} catch (error) {
			change.fail(error instanceof ValueError ? error.message : String(error));
		}
	};

	// Apply keeps the editor open on the version just written; Save and Create close it.
	const commit = async (stay: boolean) => {
		if (!(await change.commit())) return;
		if (stay) setStored(body);
		else close();
	};

	return (
		<Drawer
			withCloseButton={false}
			opened={editor !== null}
			onClose={() => {
				change.discard();
				close();
			}}
			position="right"
			trapFocus={false}
			size={width}
			styles={{
				body: {
					height: "100%",
					maxHeight: "100%",
					display: "flex",
					flexWrap: "nowrap",
					flexDirection: "column",
					gap: "var(--mantine-spacing-lg)",
				},
			}}
		>
			<DrawerResizer
				minSize={500}
				maxSize={1500}
				onResize={setWidth}
			/>

			<Group gap="sm">
				<PrimaryTitle>
					<Icon
						path={editing ? iconEdit : iconPlus}
						size="sm"
					/>
					{editing ? "Record editor" : "Record creator"}
				</PrimaryTitle>
				<Spacer />
				{parsed === null && (
					<Badge
						color="red"
						variant="light"
					>
						Invalid content
					</Badge>
				)}
				<ActionButton
					label="Close drawer"
					onClick={() => {
						change.discard();
						close();
					}}
				>
					<Icon path={iconClose} />
				</ActionButton>
			</Group>

			<Stack
				flex={1}
				gap="md"
				style={{ flexShrink: 1, flexBasis: 0 }}
			>
				{change.error && (
					<Alert
						icon={<Icon path={iconWarning} />}
						color="red.5"
						title="The engine refused this write"
						style={{ whiteSpace: "pre-wrap" }}
					>
						{change.error}
					</Alert>
				)}

				<RecordTargetFields
					value={{ table, id, from, to }}
					onChange={(next) => {
						if (next.table !== undefined) setTable(next.table);
						if (next.id !== undefined) setId(next.id);
						if (next.from !== undefined) setFrom(next.from);
						if (next.to !== undefined) setTo(next.to);
						change.discard();
					}}
					tables={writable.map((entry) => entry.name)}
					relation={family === "relation"}
					ends={ends}
					locked={editing !== null}
				/>

				<Box
					flex={1}
					pos="relative"
					mih={160}
				>
					<Label>Contents</Label>
					<CodeEditor
						pos="absolute"
						top={18}
						left={0}
						right={0}
						bottom={0}
						autoFocus
						lineNumbers={lineNumbers}
						value={body}
						onChange={edit}
						extensions={extensions}
					/>
				</Box>

				{problem && !change.preview && (
					<Text
						fz="sm"
						c="red"
					>
						The engine would refuse this: {problem}.
					</Text>
				)}
				{change.preview && <ChangePreview preview={change.preview} />}
				<Text
					fz="xs"
					c="slate"
				>
					Values take the type the schema declares; the new version holds from the time
					you preview it.
				</Text>
			</Stack>

			<Group
				gap="sm"
				style={{ flexShrink: 0 }}
			>
				{editing && (
					<Button
						variant="light"
						color="slate"
						disabled={body === stored}
						onClick={() => edit(stored)}
					>
						Revert changes
					</Button>
				)}
				<Spacer />
				{!change.preview ? (
					<Button
						variant="gradient"
						disabled={!ready}
						loading={change.busy === "preview"}
						onClick={preview}
					>
						Preview {editing ? "changes" : noun}
					</Button>
				) : editing ? (
					<>
						<Button
							variant="light"
							loading={change.busy === "commit"}
							onClick={() => commit(true)}
						>
							Apply
						</Button>
						<Button
							variant="gradient"
							loading={change.busy === "commit"}
							onClick={() => commit(false)}
						>
							Save
						</Button>
					</>
				) : (
					<Button
						variant="gradient"
						loading={change.busy === "commit"}
						rightSection={<Icon path={iconPlus} />}
						onClick={() => commit(false)}
					>
						Create {noun}
					</Button>
				)}
			</Group>
		</Drawer>
	);
}

function splitKey(key: string): [string, string] {
	const parsed = parseReferenceKey(key);
	if (!parsed)
		throw new ValueError(`${key || "an endpoint"} is not a record written as table:id`);
	return [parsed.kind, parsed.id];
}
