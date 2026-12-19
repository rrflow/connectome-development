/*
 * The settings a person chooses, each with the value it has until then. The
 * defaults are here and nowhere else.
 */
import { type } from "arktype";
import { Template } from "./connection.ts";
import { Diagram } from "./diagram.ts";
import { EmptyResultMode, ResultMode } from "./queries.ts";

const Behavior = type({
	tableSuggest: "boolean = true",
	variableSuggest: "boolean = true",
	queryErrorChecker: "boolean = true",
	enterConfirms: "boolean = false",
	querySelectionExecution: "boolean = true",
	querySelectionExecutionWarning: "boolean = true",
	windowPinned: "boolean = false",
	/** The language examples are shown in; `EXAMPLE_LANGUAGES`. */
	docsLanguage: "'cli' | 'js' | 'py' | 'go' | 'java' | 'csharp' = 'cli'",
	queryQuickClose: "boolean = true",
	recordDiagnostics: "boolean = false",
	diagnosticsHistorySize: "number = 300",
}).onUndeclaredKey("delete");

const Appearance = type({
	colorScheme: "'auto' | 'light' | 'dark' = 'dark'",
	/** Connectome's own look, or the violet one it started with. */
	accent: "'teal' | 'violet' = 'teal'",
	syntaxTheme: "'default' | 'vivid' = 'default'",
	/** Zoom levels, in percent. */
	windowScale: "number = 100",
	editorScale: "number = 100",
	queryLineNumbers: "boolean = true",
	inspectorLineNumbers: "boolean = true",
	autoCollapseDepth: "number = 0",
	defaultResultMode: ResultMode.default("combined"),
	defaultEmptyResultMode: EmptyResultMode.default("show"),
	defaultDiagramLineStyle: Diagram.get("lineStyle").default("curved"),
	defaultDiagramLinkMode: Diagram.get("linkMode").default("all"),
	defaultDiagramHoverFocus: Diagram.get("hoverFocus").default("neighbours"),
	defaultDiagramNodeContent: Diagram.get("nodeContent").default("summary"),
	defaultDiagramLayout: Diagram.get("layout").default("right"),
	sidebarMode: "'expandable' | 'compact' | 'wide' = 'wide'",
	/** Project areas left off the sidebar, by folder name; their addresses still open them. */
	hiddenSidebarAreas: type("string[]").default(() => []),
	queryOrientation: "'horizontal' | 'vertical' = 'vertical'",
	disableAnimations: "boolean = false",
}).onUndeclaredKey("delete");

/** How the desktop serves local engines; each takes a loopback port of its own. */
const Serving = type({
	/** The project directory that holds, or will hold, the engram. Empty is the app's own. */
	project: "string = ''",
	/** An `rrflow` executable to run; empty is the one on PATH. */
	executable: "string = ''",
	historySize: "number = 250",
	/** Seconds between looks at every project's instance while the window is seen. */
	instanceCheckSeconds: "number = 5",
	/**
	 * A project added from here is read by its engine, which looks for changed
	 * files this many seconds apart. 0 installs it without reading its source.
	 */
	followSeconds: "number = 5",
	/** Lines the serving console takes at once, and the milliseconds until it takes one more. */
	outputBurstLines: "number = 50",
	outputRefillMs: "number = 500",
}).onUndeclaredKey("delete");

const Templates = type({ list: Template.array().default(() => []) }).onUndeclaredKey("delete");

export const Settings = type({
	behavior: Behavior.default(() => Behavior.assert({})),
	appearance: Appearance.default(() => Appearance.assert({})),
	templates: Templates.default(() => Templates.assert({})),
	serving: Serving.default(() => Serving.assert({})),
}).onUndeclaredKey("delete");

export type ConnectomeSettings = typeof Settings.infer;
export type ConnectomeServingSettings = ConnectomeSettings["serving"];
export type SyntaxTheme = ConnectomeSettings["appearance"]["syntaxTheme"];
export type SidebarMode = ConnectomeSettings["appearance"]["sidebarMode"];
