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

const DESIGNER_PANELS: unknown[] = ["general", "fields", "statement"];

/** The values a project's own schema diagram choice may take; any other is forgotten. */
const DIAGRAM_CHOICES: Record<string, unknown[]> = {
	layout: ["spaced", "right", "left", "down"],
	nodeContent: ["name", "summary", "fields"],
	lineStyle: ["curved", "straight"],
	linkMode: ["all", "relations"],
	hoverFocus: ["none", "neighbours", "chain", "recursive"],
};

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

	// A profile holds the engine's address as `endpoint` and a control plane's
	// bearer as `controlToken`. Pre-release keeps no compatibility: a profile or
	// template saved before version 3 is not converted. It keeps its name, tabs
	// and history, its address starts empty to be entered again, and the
	// inherited block is dropped unread. A served project's address is written
	// again the next time it is served. Signing in to RRD is the engine's own,
	// with the operator credential the native process reads.

	applyToConnections(config, (con) => {
		con.endpoint ??= { protocol: "http", host: "" };
		delete con.authentication;
		delete con.lastNamespace;
		delete con.lastDatabase;
	});

	for (const template of config.settings?.templates?.list ?? []) {
		template.endpoint ??= { protocol: "http", host: "" };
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

	// The table designer remembers its open sections; the inherited drawer's
	// other section names are dropped.

	if (isArray(config.openDesignerPanels)) {
		config.openDesignerPanels = config.openDesignerPanels.filter((panel: unknown) =>
			DESIGNER_PANELS.includes(panel),
		);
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
		const content = settings.defaultDiagramNodeContent;
		settings.defaultDiagramNodeContent =
			content === "name" || content === "fields" ? content : "summary";
		const layout = settings.defaultDiagramLayout;
		settings.defaultDiagramLayout =
			layout === "spaced" || layout === "left" || layout === "down" ? layout : "right";
		for (const key of DROPPED_DIAGRAM_SETTINGS) delete settings[key];
		const hidden = settings.hiddenSidebarAreas;
		settings.hiddenSidebarAreas = isArray(hidden)
			? hidden.filter((area): area is string => typeof area === "string")
			: [];
		delete settings.sidebarViews;
	}
	applyToConnections(config, (con) => {
		for (const key of DROPPED_CONNECTION_FIELDS) delete con[key];
		if (!isObject(con.diagram)) {
			delete con.diagram;
			return;
		}
		const choices = con.diagram as Record<string, unknown>;
		con.diagram = Object.fromEntries(
			Object.entries(choices).filter(([key, value]) => DIAGRAM_CHOICES[key]?.includes(value)),
		);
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
