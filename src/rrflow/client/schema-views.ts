/** The engine's schema registry as Connectome reads it (`rrd_schema`, src-tauri/src/rrd.rs). */

/** One part of an engram's catalogue, such as a service or subject area. */
export interface RrdSchemaDomain {
	title: string;
	description?: string;
	/** Omitted for a top-level domain. */
	parent?: string;
}

/** A tag category: its tags, what it tags, and how many tags a kind may carry. */
export interface RrdSchemaCategory {
	title: string;
	description?: string;
	targets: string;
	cardinality: string;
	open: boolean;
	tags: Record<string, { title: string; description?: string }>;
}

/** The whole schema registry the engine read (`rrd_schema`, src-tauri/src/rrd.rs). */
export interface RrdSchemaView {
	known_at_cursor: number;
	read_manifest_sha256: string;
	schema_revision: number | null;
	/** The registry's migration label; null when no schema is installed. */
	migration: string | null;
	/** The catalogue as the engine sent it: rrflowQL TABLE statements. */
	statements: string | null;
	domains: Record<string, RrdSchemaDomain>;
	categories: Record<string, RrdSchemaCategory>;
	tables: {
		name: string;
		model: string;
		mode: string;
		properties: Record<string, unknown>;
		additional_properties: boolean;
		/** The domain the table belongs to: its own, or `default`, or `rrflow` for engine kinds. */
		domain: string;
		tags: { category: string; tag: string }[];
	}[];
}

/** The schema registry every view reads; one cached read per session. */
export function schemaQueryKey(sessionKey: string) {
	return ["rrd-schema", sessionKey] as const;
}
