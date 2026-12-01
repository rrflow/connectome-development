import { create } from "zustand";
import { parseReference, type RecordReference } from "~/rrflow/client/references";

/** What the record editor writes: a new record, perhaps of a table or pre-filled, or an existing one. */
export type EditorTarget =
	| { mode: "create"; table: string | null; content: Record<string, unknown> | null }
	| { mode: "edit"; reference: RecordReference };

interface Inspector {
	/** The records opened in turn; the last is on screen. */
	history: RecordReference[];
	/** When a record was last opened: opening the same one again shows it again. */
	opened: number;
	editor: EditorTarget | null;
	/** Opens a record, or a `kind:id` / `record:kind:id` text naming one. */
	inspect: (target: RecordReference | string) => void;
	back: () => void;
	close: () => void;
	create: (table?: string | null, content?: Record<string, unknown> | null) => void;
	edit: (reference: RecordReference) => void;
	closeEditor: () => void;
}

/** Records walked back through with Back. */
const MAX_HISTORY = 30;

const same = (a: RecordReference, b: RecordReference) =>
	a.family === b.family && a.kind === b.kind && a.id === b.id;

/**
 * The window's record inspector and record editor. Any view opens a record
 * here; the project's inspector host reads it from the engine and shows it in
 * the details column.
 */
export const useInspector = create<Inspector>((set) => ({
	history: [],
	opened: 0,
	editor: null,
	inspect: (target) => {
		const reference = typeof target === "string" ? parseReference(target) : target;
		if (!reference) return;
		set((state) => {
			const current = state.history.at(-1);
			const history =
				current && same(current, reference)
					? state.history
					: [...state.history, reference].slice(-MAX_HISTORY);
			return { history, opened: Date.now() };
		});
	},
	back: () =>
		set((state) => (state.history.length > 1 ? { history: state.history.slice(0, -1) } : {})),
	close: () => set({ history: [] }),
	create: (table = null, content = null) => set({ editor: { mode: "create", table, content } }),
	edit: (reference) => set({ editor: { mode: "edit", reference } }),
	closeEditor: () => set({ editor: null }),
}));
