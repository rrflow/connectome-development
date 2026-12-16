import { historyField } from "@codemirror/commands";
import { EditorState } from "@codemirror/state";
import { useEffect, useRef } from "react";
import type { StateSnapshot } from "~/components/CodeEditor";
import { useStable } from "~/hooks/state/stable";
import type { QueryTab } from "~/shared/types";
import { useQueryStore } from "~/stores/query";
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
	const kept = useQueryStore((state) => state.queryState[tab.id]) as StateSnapshot | undefined;
	const remember = useQueryStore((state) => state.updateQueryState);
	const writes = useRef(new Map<string, ReturnType<typeof setTimeout>>());
	const unread = kept === undefined;

	// biome-ignore lint/correctness/useExhaustiveDependencies: a tab is read once, not at each change to it
	useEffect(() => {
		if (unread) void readQuery(tab).then((text) => remember(tab.id, snapshot(text)));
	}, [tab.id, unread, remember]);

	const change = useStable((text: string, state: StateSnapshot) => {
		remember(tab.id, state);
		clearTimeout(writes.current.get(tab.id));
		// The tab typed in is the one written, also when another is open by then.
		const write = () => {
			writes.current.delete(tab.id);
			void writeQuery(connection, tab, text);
		};
		writes.current.set(tab.id, setTimeout(write, WRITE_AFTER));
	});

	return { state: kept ?? BLANK, change };
}
