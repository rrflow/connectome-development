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
export function applyMigrations(config: any): ConnectomeConfig {
	const _version = config.configVersion ?? -1;

	// Connections hold only an RRD address and a control-plane token; signing in
	// is RRD's own, with the operator credential the native process reads.

	applyToConnections(config, (con) => {
		const auth = con.authentication ?? {};
		con.authentication = {
			protocol: auth.protocol === "https" || auth.protocol === "wss" ? "https" : "http",
			hostname: typeof auth.hostname === "string" ? auth.hostname : "",
			token: typeof auth.token === "string" ? auth.token : "",
		};
		con.lastNamespace = undefined;
		con.lastDatabase = undefined;
	});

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

	// 3.0.8 -> 3.1.0: Add default designer options & query types

	applyToConnections(config, (con) => {
		con.diagramAlgorithm ??= "default";
		con.diagramDirection ??= "default";
		con.diagramLineStyle ??= "default";
		con.diagramLinkMode ??= "default";
		con.diagramMode ??= "default";

		for (const query of con.queries ?? []) {
			query.type ??= "config";
		}
	});

	// 3.6.6 -> 3.7.0: Add default designer strategy
	applyToConnections(config, (con) => {
		con.diagramStrategy ??= "NETWORK_SIMPLEX";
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
