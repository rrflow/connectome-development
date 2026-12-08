import { isArray, isObject } from "radash";
import type { ConnectomeConfig } from "~/shared/types";

/**
 * Apply migrations to the config object
 *
 * Policy:
 * - The config version is only incremented when backwards-breaking changes are made
 * - Config version bumps should only be shipped in major releases
 * - Non-backwards-breaking changes must be compatible with the previous version
 * - Additions to the config should have a default value in defaults, or computed here
 */
const DROPPED_DIAGRAM_SETTINGS = [
	"defaultDiagramAlgorithm",
	"defaultDiagramDirection",
	"defaultDiagramStrategy",
	"defaultDiagramMode",
];

const DROPPED_CONNECTION_FIELDS = [
	"diagramAlgorithm",
	"diagramDirection",
	"diagramStrategy",
	"diagramLineStyle",
	"diagramLinkMode",
	"diagramHoverFocus",
	"diagramMode",
	"graphqlQuery",
	"graphqlVariables",
	"graphqlShowVariables",
];

export function applyMigrations(config: any): ConnectomeConfig {
	const _version = config.configVersion ?? -1;

	// Version 3: a profile holds the engine's address as `endpoint` and a
	// control plane's bearer as `controlToken`. Versions 1 and 2 kept both in
	// the inherited `authentication` block, which this converts once, for
	// profiles and templates alike; nothing reads the old block afterwards.
	// Signing in to RRD is the engine's own, with the operator credential the
	// native process reads.

	const endpointOf = (block: any) => ({
		protocol: block?.protocol === "https" || block?.protocol === "wss" ? "https" : "http",
		host:
			typeof block?.host === "string"
				? block.host
				: typeof block?.hostname === "string"
					? block.hostname
					: "",
	});

	applyToConnections(config, (con) => {
		const old = con.authentication;
		con.endpoint = endpointOf(con.endpoint ?? old);
		if (typeof old?.token === "string" && old.token) con.controlToken ??= old.token;
		delete con.authentication;
		delete con.lastNamespace;
		delete con.lastDatabase;
	});

	for (const template of config.settings?.templates?.list ?? []) {
		template.endpoint = endpointOf(template.endpoint ?? template.values);
		delete template.values;
	}

	// Query results are JSON, and zero-row results replace NONE results: the
	// Query view runs rrflowQL, which has neither value literals nor NONE.

	const RESULT_MODES = ["combined", "single", "table", "graph", "live", "plan"];
	const emptyMode = (mode: unknown) => (mode === "hide" || mode === "collapse" ? mode : "show");

	applyToConnections(config, (con) => {
		for (const query of con.queries || []) {
			query.emptyResultMode ??= emptyMode(query.noneResultMode);
			if (!RESULT_MODES.includes(query.resultMode)) query.resultMode = "combined";
			delete query.noneResultMode;
			delete query.resultFormat;
		}
	});

	if (isObject(config.settings?.appearance)) {
		const appearance = config.settings.appearance;
		appearance.defaultEmptyResultMode ??= emptyMode(appearance.defaultNoneResultMode);
		delete appearance.defaultNoneResultMode;
		delete appearance.defaultResultFormat;
	}

	// Queries carry a type.

	applyToConnections(config, (con) => {
		for (const query of con.queries ?? []) {
			query.type ??= "config";
		}
	});

	// The schema diagram honours three settings; the inherited layout options
	// it cannot draw, and the inherited GraphQL editor's fields, are dropped,
	// and old values map to the nearest kept one.

	const appearance = config.settings?.appearance;
	if (isObject(appearance)) {
		const settings = appearance as Record<string, unknown>;
		const style = settings.defaultDiagramLineStyle;
		settings.defaultDiagramLineStyle = style === "straight" ? "straight" : "curved";
		settings.defaultDiagramLinkMode =
			settings.defaultDiagramLinkMode === "relations" ? "relations" : "all";
		const focus = settings.defaultDiagramHoverFocus;
		settings.defaultDiagramHoverFocus =
			focus === "none" || focus === "chain" || focus === "recursive" ? focus : "neighbours";
		for (const key of DROPPED_DIAGRAM_SETTINGS) delete settings[key];
	}
	applyToConnections(config, (con) => {
		for (const key of DROPPED_CONNECTION_FIELDS) delete con[key];
	});

	// 3.5.8 -> 3.6.0: Add default diagnostics history size

	config.settings.behavior.recordDiagnostics ??= false;
	config.settings.behavior.diagnosticsHistorySize ??= 300;

	return config;
}

function applyToConnections(config: any, cb: (con: any) => void) {
	if (config.connections && isArray(config.connections)) {
		for (const con of config.connections) {
			cb(con);
		}
	}
}
