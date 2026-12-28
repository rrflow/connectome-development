import { useDebouncedValue } from "@mantine/hooks";
import { useLayoutEffect, useMemo, useState } from "react";
import type { RecordTarget } from "~/project/inspector/RecordTargetFields";
import { type RecordSession, useRecordRead } from "~/project/inspector/useRecordRead";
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
	type WriteFamily,
	writeFamily,
} from "~/rrflow/client/mutations";
import { endOf, referenceKey } from "~/rrflow/client/references";
import { isCanonicalId, parseReferenceKey, reference, ValueError } from "~/rrflow/model";
import { describeRrdError } from "~/rrflow/runtime";
import type { RrdQueryRowView } from "~/rrflow/session";
import { useChange } from "~/shared/ui/change/useChange";
import type { EditorTarget } from "~/shared/ui/inspector/store";

const EMPTY = "{\n    \n}";
/** How long after the last keystroke what was typed is checked, in milliseconds. */
const CHECK_AFTER = 250;

/** What a person typed over what the form started with. */
type Typed = Partial<RecordTarget> & { body?: string };

const textOf = (contents: Record<string, unknown>) => JSON.stringify(contents, null, 4);

/** The contents as an object, or null while they are not one. */
function parse(text: string): Record<string, unknown> | null {
	try {
		const parsed = JSON.parse(text);
		return typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
	} catch {
		return null;
	}
}

/** The contents a new record starts with, without the fields the engine gives every row. */
function copied(contents: Record<string, unknown> | null, family: WriteFamily | null): string {
	if (!contents) return EMPTY;
	const given = new Set(BUILT_IN_FIELDS[family ?? "relation"]);
	const kept = Object.entries(contents).filter(([name]) => !given.has(name));
	return textOf(Object.fromEntries(kept));
}

/** Where a stored relation starts or ends, as the form writes it. */
function endText(row: RrdQueryRowView | undefined, end: "from" | "to"): string {
	const held = row && endOf(row.values, end);
	return held ? referenceKey(held) : "";
}

function endReference(text: string) {
	const parsed = parseReferenceKey(text);
	if (!parsed) throw new ValueError(`${text} is not a record written as table:id`);
	return reference(parsed.kind, parsed.id);
}

/**
 * The record editor's form. It starts with the record the engine holds, or
 * with what a new record was given, and keeps only what is typed over that, so
 * nothing typed is lost when the engine answers. A write waits until the
 * record being edited was read, until a new record's id is known to be free,
 * and until the contents pass the schema's rules.
 */
export function useRecordForm(
	session: RecordSession,
	tables: TableDeclaration[],
	editor: EditorTarget | null,
) {
	const change = useChange(session.client);
	const [typed, setTyped] = useState<Typed>({});
	const editing = editor?.mode === "edit" ? editor.reference : null;
	const creating = editor?.mode === "create" ? editor : null;
	const writable = useMemo(
		() => tables.filter(({ model }) => writeFamily(model) !== null).map(({ name }) => name),
		[tables],
	);

	const held = useRecordRead(session, editing);
	const row = held.data?.rows[0];
	const table = editing?.kind ?? typed.table ?? creating?.table ?? writable[0] ?? "";
	const declaration = tables.find(({ name }) => name === table);
	const family = declaration ? writeFamily(declaration.model) : null;
	const stored = useMemo(() => {
		if (creating) return copied(creating.content, family);
		return row && family ? textOf(editableProperties(row, family)) : EMPTY;
	}, [creating, row, family]);

	const body = typed.body ?? stored;
	const target: RecordTarget = {
		table,
		id: editing?.id ?? typed.id ?? "",
		from: typed.from ?? endText(row, "from"),
		to: typed.to ?? endText(row, "to"),
	};
	const { id, from, to } = target;

	// Before the browser paints, so nothing of the record written last is ever on screen.
	// biome-ignore lint/correctness/useExhaustiveDependencies: it starts over only when the editor opens on something else
	useLayoutEffect(() => {
		setTyped({});
		change.discard();
	}, [editor]);

	// A write to an id that is held would replace that record, so a new one never takes it.
	const [settledId] = useDebouncedValue(id, CHECK_AFTER);
	const asked = creating && family && settledId === id && isCanonicalId(id);
	const namesake = useRecordRead(session, asked ? { family, kind: table, id } : null);
	const taken = Boolean(asked && namesake.data?.rows.length);
	const idFree = id === "" || Boolean(asked && namesake.isSuccess && !taken);

	const parsed = parse(body);
	const [settled] = useDebouncedValue(body, CHECK_AFTER);
	const problem = useMemo(() => {
		const contents = parse(settled);
		if (!contents || !family) return null;
		return contentsProblem(contents, declaration, family, row?.typed);
	}, [settled, declaration, family, row]);
	const linked =
		family !== "relation" ||
		(parseReferenceKey(from) !== null && parseReferenceKey(to) !== null);

	/** Why this record cannot be written, once the engine was asked for it. */
	let blocked: string | null = null;
	if (editing && held.isError) blocked = describeRrdError(held.error);
	else if (asked && namesake.isError) blocked = describeRrdError(namesake.error);
	else if (editing && held.data && !row) {
		blocked = `The engine holds no ${referenceKey(editing)} now.`;
	}

	const type = (next: Typed) => {
		setTyped((current) => ({ ...current, ...next }));
		if (change.preview || change.error) change.discard();
	};

	const preview = () => {
		if (!parsed || !family || !declaration) return;
		try {
			const written = reference(table, id || generateId());
			const rules = declaredProperties(declaration, family);
			const properties = typedProperties(parsed, rules, row?.typed);
			const now = Date.now();
			void change.propose([
				family === "relation"
					? putRelation(written, endReference(from), endReference(to), properties, now)
					: putRecord(written, properties, now),
			]);
		} catch (error) {
			change.fail(error instanceof Error ? error.message : String(error));
		}
	};

	/** Writes what was previewed. True when the engine wrote it. */
	const commit = async () => {
		if (!(await change.commit())) return false;
		if (editing) {
			await held.refetch();
			setTyped({});
		}
		return true;
	};

	return {
		change,
		target,
		body,
		type,
		writable,
		ends: relationEnds(declaration),
		editing: editing !== null,
		relation: family === "relation",
		taken,
		blocked,
		/** Whether the contents are an object. */
		valid: parsed !== null,
		/** Why the engine would refuse the contents. */
		problem,
		changed: body !== stored,
		revert: () => type({ body: undefined }),
		ready:
			parsed !== null &&
			family !== null &&
			settled === body &&
			problem === null &&
			linked &&
			(editing ? row !== undefined : idFree),
		preview,
		commit,
	};
}

export type RecordForm = ReturnType<typeof useRecordForm>;
