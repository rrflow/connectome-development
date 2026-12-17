/*
 * How a table list (the Explorer, the schema diagram) shows a table: the icon
 * and order of its model, and a line naming its model and mode.
 */
import {
	iconChart,
	iconFile,
	iconHistory,
	iconKey,
	iconMarker,
	iconRelation,
	iconTable,
	iconTarget,
} from "~/shared/assets/icons";

interface Kind {
	icon: string;
	/** Records first, then events, then relations, then the rest. */
	order: number;
}

const KINDS: Record<string, Kind> = {
	document: { icon: iconTable, order: 0 },
	relational: { icon: iconTable, order: 0 },
	graph_node: { icon: iconTable, order: 0 },
	reasoning_record: { icon: iconTable, order: 0 },
	lifecycle_record: { icon: iconTable, order: 0 },
	key_value: { icon: iconKey, order: 0 },
	event: { icon: iconHistory, order: 1 },
	lifecycle_event: { icon: iconHistory, order: 1 },
	reasoning_event: { icon: iconHistory, order: 1 },
	graph_relation: { icon: iconRelation, order: 2 },
	geo: { icon: iconMarker, order: 3 },
	time_series: { icon: iconChart, order: 3 },
	vector: { icon: iconTarget, order: 3 },
	object: { icon: iconFile, order: 3 },
};

const OTHER: Kind = { icon: iconTable, order: 4 };

/** A model or mode as it is read: `graph_relation` is "graph relation". */
export const words = (value: string) => value.replaceAll("_", " ");

export type TableEntry = ReturnType<typeof tableEntry>;

export function tableEntry(table: { name: string; model: string; mode: string }) {
	const kind = KINDS[table.model] ?? OTHER;
	return {
		name: table.name,
		icon: kind.icon,
		order: kind.order,
		description: table.mode
			? `${words(table.model)} · ${words(table.mode)}`
			: words(table.model),
	};
}
