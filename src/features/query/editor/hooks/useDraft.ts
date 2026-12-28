import { historyField } from "@codemirror/commands";
import { EditorState } from "@codemirror/state";
import { useEffect, useRef, useState } from "react";
import { useEditorStore } from "~/features/query/editor/state/editors";
import type { StateSnapshot } from "~/shared/ui/editor/useEditorView";
import { useStable } from "~/shared/ui/hooks/useStable";
import type { QueryTab } from "~/shell/config/model/queries";
import { readQuery, writeQuery } from "../services/strategy";
import { useQueryWorkspace } from "./useQueryWorkspace";

/** How long typing has to pause before the script is written, in milliseconds. */
const WRITE_AFTER = 500;

/** What is kept of an editor beyond its text, so a tab returned to can still undo. */
export const KEPT = { history: historyField };

const snapshot = (doc = "") => EditorState.create({ doc }).toJSON(KEPT) as StateSnapshot;
const BLANK = snapshot();

/**
 * The editor state of one tab: kept while the window is open, read from where
 * the tab keeps its script the first time, and written back as it is typed.
 */
export function useDraft(tab: QueryTab) {
	const { connection } = useQueryWorkspace();
	const kept = useEditorStore((state) => state.queryState[tab.id]) as StateSnapshot | undefined;
	const remember = useEditorStore((state) => state.updateQueryState);
	const writes = useRef(new Map<string, ReturnType<typeof setTimeout>>());
	const unread = kept === undefined;
	/** The tab whose script could not be read. */
	const [failed, setFailed] = useState<string>();

	const read = useStable(async () => {
		const text = await readQuery(tab);
		setFailed(text === undefined ? tab.id : undefined);
		if (text !== undefined) remember(tab.id, snapshot(text));
	});

	// biome-ignore lint/correctness/useExhaustiveDependencies: a tab is read once, not at each change to it
	useEffect(() => {
		if (unread) void read();
	}, [tab.id, unread]);

	const change = useStable((text: string, state: StateSnapshot) => {
		// What was never read is not written over.
		if (unread) return;
		remember(tab.id, state);
		clearTimeout(writes.current.get(tab.id));
		// The tab typed in is the one written, also when another is open by then.
		const write = () => {
			writes.current.delete(tab.id);
			void writeQuery(connection, tab, text);
		};
		writes.current.set(tab.id, setTimeout(write, WRITE_AFTER));
	});

	return {
		state: kept ?? BLANK,
		change,
		readOnly: unread,
		/** Reads the script again, when it could not be read. */
		retry: unread && failed === tab.id ? read : undefined,
	};
}
