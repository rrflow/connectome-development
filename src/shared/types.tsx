import type { ElementProps, MantineColorScheme } from "@mantine/core";
import { AboutMetadata } from "@tauri-apps/api/menu";
import type { FeatureFlagMap } from "~/shared/util/config/feature-flags";

export type MiniAppearance = "normal" | "compact" | "plain";
export type BannerType = "info" | "warning" | "important";
export type Base = "ROOT" | "NAMESPACE" | "DATABASE";
export type ColorScheme = "light" | "dark";
/** How the schema diagram draws links. */
export type DiagramLineStyle = "curved" | "straight";
/** Which links the schema diagram draws: relations and event subjects, or relations only. */
export type DiagramLinks = "all" | "relations";
/** What hovering a table lights; `HoverFocus` in `shared/ui/graph/focus.ts`. */
export type DiagramHoverFocus = "none" | "neighbours" | "chain" | "recursive";
/** How the schema diagram places tables: spaced by links, or layered along them; `Arrangement` in `shared/ui/graph/live-layout.ts`. */
export type DiagramLayout = "spaced" | "right" | "left" | "down";
/** What a schema diagram node shows: its name, or its name and counts. */
export type DiagramNodeContent = "name" | "summary" | "fields";

/** How a schema diagram is drawn; Settings hold the app's defaults. */
export interface DiagramOptions {
	layout: DiagramLayout;
	nodeContent: DiagramNodeContent;
	lineStyle: DiagramLineStyle;
	linkMode: DiagramLinks;
	hoverFocus: DiagramHoverFocus;
}

/** A project's own diagram choices; one it has not made follows the default. */
export type DiagramChoices = Partial<DiagramOptions>;
/** A section of the table designer; the open ones are remembered app-wide. */
export type DesignerPanel = "general" | "fields" | "statement";
export type InstallMode = "fresh" | "existing";
/** How the combined result shows a query that returned zero rows. */
export type EmptyResultMode = "show" | "hide" | "collapse";
export type Orientation = "horizontal" | "vertical";
export type Platform = "darwin" | "windows" | "linux";
export type Protocol = "http" | "https";
export type ResultMode = "combined" | "single" | "table" | "graph" | "live" | "plan";
export type ScaleStep = "75" | "90" | "100" | "110" | "125" | "150";
export type SchemaMode = "schemaless" | "schemafull";
export type SidebarMode = "expandable" | "compact" | "wide" | "fill";
export type SourceMode = "schema" | "infer";
export type SyntaxTheme = "default" | "vivid";
export type TableType = "ANY" | "NORMAL" | "RELATION";
export type TableVariant = "normal" | "relation" | "view";
export type UrlTarget = "internal" | "external";
export type ViewRequirement = "database";
export type QueryType = "config" | "file";
export type AuthState = "unknown" | "loading" | "authenticated" | "unauthenticated";
export type MonitorType = "metrics" | "logs";
export type MonitorSeverity = "info" | "warning" | "error";
export type FunctionType = "function" | "model";
export type MigrationIssueSeverity = "might_break" | "will_break" | "breaking_resolution";
export type MigrationIssueKind = "incompatible feature";
export type MigrationIssueTruncation = "none" | "start" | "end" | "both";
export type GlobalPage = "/overview";
/**
 * Where an intent or a `connectome://` link takes the window: a view of the open
 * project, named by its path under the project, such as `workbench/query`.
 */
export type IntentTarget = string;

export type AppMenuItemType =
	| "Separator"
	| "Copy"
	| "Cut"
	| "Paste"
	| "SelectAll"
	| "Undo"
	| "Redo"
	| "Minimize"
	| "Maximize"
	| "Fullscreen"
	| "Hide"
	| "HideOthers"
	| "ShowAll"
	| "CloseWindow"
	| "Quit"
	| "Services"
	| "Command"
	| "Custom"
	| {
			About: AboutMetadata | null;
	  };

export type CodeLang = "cli" | "rust" | "js" | "go" | "py" | "csharp" | "java" | "php" | "c";

export type OpenFn = (id: string | null) => void;
export type ColumnSort = [string, "asc" | "desc"];
export type KeyBindings = Record<string, string[]>;
export type Open<T> = T & { [key: string]: any };
export type FeatureCondition<R = boolean> = (flags: FeatureFlagMap) => R;
export type Selectable<T extends string = string> = { label: string; value: T };
export type Listable<T extends string = string> = Selectable<T> & {
	description?: string;
	icon?: string;
};
export type Snippets = Partial<Record<CodeLang, string>>;
export type Identified<T = object, I = string> = T & { id: I };
export type PartialId<T extends { id: I }, I = string> = Pick<T, "id"> & Partial<T>;
export type Assign<T, O extends object> = Omit<T, keyof O> & O;
export type Flags<T extends string> = Partial<Record<T, boolean>>;

/**
 * Where an RRD engine or a control plane listens: the protocol and the host
 * with its port. Signing in to RRD is the engine's own, with the operator
 * credential file the native process reads (`runtimeCredential`); this window
 * holds no password.
 */
export interface Endpoint {
	protocol: Protocol;
	host: string;
}

export type WorkbenchRunKind =
	| "testing"
	| "reverse-engineering"
	| "optimization"
	| "release-update";

export interface WorkbenchDefinition {
	id: string;
	name: string;
	description: string;
	createdAtUnixMs: number;
	updatedAtUnixMs: number;
}

export interface WorkbenchReceipt {
	id: string;
	workbenchId: string;
	kind: WorkbenchRunKind;
	intent: string;
	context: string;
	diagnostics: string;
	recordedAtUnixMs: number;
}

export interface WorkbenchTemplateStep {
	id: string;
	title: string;
	detail: string;
	route: string;
	linkedPathId?: string;
}

export type WorkbenchLearningEventKind = "did-you-know" | "knowledge-drop" | "factoid";

export type WorkbenchLearningEventMode = "passive" | "interactive";

export type WorkbenchLearningActionName =
	| "navigate-route"
	| "refresh-storage-signals"
	| "refresh-governed-flights"
	| "open-workbench"
	| "capture-runtime-receipt";

export interface WorkbenchLearningAction {
	id: string;
	name: WorkbenchLearningActionName;
	label: string;
	payload?: string;
}

export type WorkbenchLearningTriggerKind =
	| "manual"
	| "cold-signal"
	| "linked-path-missing"
	| "governed-flights-available";

export interface WorkbenchLearningTrigger {
	id: string;
	kind: WorkbenchLearningTriggerKind;
	description: string;
}

export interface WorkbenchLearningEvent {
	id: string;
	kind: WorkbenchLearningEventKind;
	mode: WorkbenchLearningEventMode;
	title: string;
	body: string;
	component: "card" | "alert" | "badge";
	route?: string;
	requiresOperatorSignoff: boolean;
	triggers: WorkbenchLearningTrigger[];
	actions: WorkbenchLearningAction[];
	catamorphismTarget: string;
	catamorphismNote: string;
}

export interface WorkbenchDatasetTemplate {
	id: string;
	name: string;
	description: string;
	schema: string;
	skills: string[];
	researchReferences: string[];
	minimumRequirements: string[];
	filePatterns: string[];
	folderPatterns: string[];
	createdAtUnixMs: number;
	updatedAtUnixMs: number;
	steps: WorkbenchTemplateStep[];
	learningEvents: WorkbenchLearningEvent[];
}

export type WorkbenchLinkedPathStatus =
	| "unknown"
	| "available"
	| "missing"
	| "disconnected"
	| "error";

export interface WorkbenchLinkedPath {
	id: string;
	label: string;
	path: string;
	kind: "file" | "directory";
	status: WorkbenchLinkedPathStatus;
	lastCheckedAtUnixMs?: number;
	lastConnectedAtUnixMs?: number;
	message?: string;
}

export type WorkbenchRemoteSourceProvider = "google-drive" | "google-docs-relay";

export type WorkbenchRemoteSourceMode = "import" | "rag" | "tests" | "mixed";

export interface WorkbenchRemoteSource {
	id: string;
	label: string;
	provider: WorkbenchRemoteSourceProvider;
	mode: WorkbenchRemoteSourceMode;
	url: string;
	relayUrl?: string;
	note?: string;
	status: "configured" | "needs-auth" | "offline";
	createdAtUnixMs: number;
	updatedAtUnixMs: number;
}

export interface ConnectionWorkbenchState {
	workbenches: WorkbenchDefinition[];
	activeWorkbenchId?: string;
	receipts: WorkbenchReceipt[];
	templates: WorkbenchDatasetTemplate[];
	linkedPaths: WorkbenchLinkedPath[];
	remoteSources?: WorkbenchRemoteSource[];
}

export interface Connection {
	id: string;
	name: string;
	target?: "runtime" | "diagnostics" | "control-plane";
	runtimeInstance?: string;
	/** Path to the installed RRD operator credential file. A reference only: the native process reads it. */
	runtimeCredential?: string;
	/** The canonical project directory whose instance this connection opens. */
	runtimeProject?: string;
	/** An SSH config host that carries a loopback-only engine on another machine. */
	runtimeSshHost?: string;
	icon: number;
	labels?: string[];
	instance?: boolean;
	queries: QueryTab[];
	activeQuery: string;
	queryHistory: HistoryQuery[];
	endpoint: Endpoint;
	/** The bearer a control-plane profile presents. */
	controlToken?: string;
	pinnedTables: string[];
	designerTableList: boolean;
	/** This project's own schema diagram choices. */
	diagram?: DiagramChoices;
	/** The table the API reference's guide last documented. */
	docsTable?: string;
	explorerTableList: boolean;
	queryTabList: boolean;
	graphLabels?: Record<string, string[]>;
	graphShowStray?: boolean;
	graphStraightEdges?: boolean;
	workbench?: ConnectionWorkbenchState;
}

export interface Template {
	id: string;
	name: string;
	icon: number;
	/** The engine's address. */
	endpoint: Endpoint;
	labels?: string[];
	runtimeInstance?: string;
	runtimeSshHost?: string;
	runtimeProject?: string;
	/** Path to an operator credential file; the native process reads it. */
	runtimeCredential?: string;
}

export interface ConnectomeBehaviorSettings {
	updateChecker: boolean;
	tableSuggest: boolean;
	variableSuggest: boolean;
	queryErrorChecker: boolean;
	enterConfirms: boolean;
	querySelectionExecution: boolean;
	querySelectionExecutionWarning: boolean;
	windowPinned: boolean;
	docsLanguage: CodeLang;
	queryQuickClose: boolean;
	sidekickPanel: boolean;
	recordDiagnostics: boolean;
	diagnosticsHistorySize: number;
}

export interface ConnectomeAppearanceSettings {
	colorScheme: MantineColorScheme;
	syntaxTheme: SyntaxTheme;
	windowScale: number;
	editorScale: number;
	queryLineNumbers: boolean;
	inspectorLineNumbers: boolean;
	autoCollapseDepth: number;
	defaultResultMode: ResultMode;
	defaultEmptyResultMode: EmptyResultMode;
	defaultDiagramLineStyle: DiagramLineStyle;
	defaultDiagramLinkMode: DiagramLinks;
	defaultDiagramHoverFocus: DiagramHoverFocus;
	defaultDiagramNodeContent: DiagramNodeContent;
	defaultDiagramLayout: DiagramLayout;
	sidebarMode: SidebarMode;
	/** Project areas left off the sidebar, by folder name; still reachable by address. */
	hiddenSidebarAreas: string[];
	queryOrientation: Orientation;
	disableAnimations: boolean;
}

export interface ConnectomeTemplateSettings {
	list: Template[];
}

/** How the desktop serves local RRFlow engines; each picks its own loopback port. */
export interface ConnectomeServingSettings {
	/** The project directory that holds, or will hold, the engram. Empty means the app's default engram. */
	project: string;
	/** An explicit `rrflow` executable; empty means the one on PATH. */
	executable: string;
	historySize: number;
	/** Seconds between looks at every project's instance while the app is visible. */
	instanceCheckSeconds: number;
	outputBurstLines: number; // lines the serving console takes at once
	outputRefillMs: number; // milliseconds for one of those lines to come back
}

/** How the desktop chose the engine it ran. */
export type EngineSource = "override" | "sidecar" | "path";

/** The `rrflow` executable the desktop ran: where, how it was chosen, and what it hashes to. */
export interface EngineBinding {
	path: string;
	source: EngineSource;
	sha256: string;
	/** The RRFlow revision a bundled engine was built from. */
	revision?: string;
}

export interface EngramSelection {
	project: string;
	mode?: InstallMode; // a pending preview states it; absent, the folder decides
	executable: string;
	/** The identity a pending installation preview was planned with. */
	installationIdentity?: string;
	/** Explicit per-project mapping path; never contains credential values. */
	endpointCredentialMapping?: string;
}

export interface EngramPreview {
	project: string;
	mode: InstallMode | null; // present with `installation`: what the folder called for
	engine: EngineBinding;
	installation: { installation: { plan_sha256: string }; [key: string]: unknown } | null;
	/** Present with `installation`: keep it with the preview to apply the same plan. */
	installation_identity: string | null;
}

/** The engram the native process is serving, as the webview may see it: coordinates only. */
export interface ServedEngram {
	project: string;
	endpoint: string;
	instance: string;
	credential_path: string;
	installed: boolean;
	/** Who started the instance: this desktop, or a process elsewhere. */
	origin: InstanceOrigin;
	/** The engine this desktop ran; absent for an instance started elsewhere. */
	engine?: EngineBinding;
	/** The mapping path this desktop started the engine with; never its contents. */
	endpoint_credentials?: string | null;
}

export type EngramStageName = "engine" | "attach" | "install" | "serve" | "ready";

export type InstanceState = "starting" | "ready" | "stopping" | "stopped" | "failed";
export type InstanceOrigin = "connectome" | "elsewhere";

/** One project's RRFlow instance as the native registry tracks it. */
export interface ProjectInstance {
	project: string;
	state: InstanceState;
	origin: InstanceOrigin;
	/** The boundary a start or an attach last reached, or where it failed. */
	stage?: EngramStageName | "stop";
	/** What this state means for this instance. */
	detail: string;
	/** The instance's coordinates once it is ready. */
	engram?: ServedEngram;
	/** The native registry's transition number when this was observed. */
	revision: number;
}

/** Every tracked instance, as of one native transition number. */
export interface InstanceStatus {
	revision: number;
	instances: ProjectInstance[];
}
export type EngramStageState = "running" | "done" | "skipped" | "failed" | "stopped";

/** One boundary of the serve sequence, reported by the native process as it is reached. */
export interface EngramStage {
	stage: EngramStageName;
	state: EngramStageState;
	detail: string;
}

export interface QueryTab {
	id: string;
	type: QueryType;
	query: string; // NOTE Query string for config type, path for file type
	name?: string;
	variables: string;
	valid: boolean; // TODO Remove
	resultMode: ResultMode;
	emptyResultMode: EmptyResultMode;
	showVariables: boolean;
}

export interface HistoryQuery {
	id: string;
	query: string;
	timestamp: number;
	origin?: string;
}

export interface SavedQuery {
	id: string;
	query: string;
	name: string;
	tags: string[];
}

export interface ConnectomeSettings {
	behavior: ConnectomeBehaviorSettings;
	appearance: ConnectomeAppearanceSettings;
	templates: ConnectomeTemplateSettings;
	serving: ConnectomeServingSettings;
}

export interface ConnectomeConfig {
	configVersion: number;
	previousVersion: string;
	connections: Connection[];
	activeResource: string;
	savedQueries: SavedQuery[];
	lastPromptedVersion: string | null;
	lastViewedNewsAt: number | null;
	settings: ConnectomeSettings; // TODO Rename to preferences and flatten inner objects
	keybindings: KeyBindings;
	featureFlags: Partial<FeatureFlagMap>;
	openDesignerPanels: DesignerPanel[];
	commandHistory: string[];
	onboarding: string[];
}

export interface AccessJwt {
	issuer: {
		alg: string;
		key: string;
	};
	verify:
		| {
				url: string;
		  }
		| {
				alg: string;
				key: string;
		  };
}

export interface TableView {
	expr: string;
	cond: string;
	group: string;
}

export interface Permissions {
	select: boolean | string;
	create: boolean | string;
	update: boolean | string;
	delete: boolean | string;
}

export interface Kind {
	kind: TableType;
	enforced?: boolean;
	in?: string[];
	out?: string[];
}

export interface GlobalPageInfo {
	id: GlobalPage;
	name: string;
	icon: string;
	aliases?: string[];
	disabled?: (condition: GlobalCondition) => boolean;
}

export interface GlobalCondition {
	flags: FeatureFlagMap;
}

export interface Dataset {
	name: string;
	path: string;
}

export interface Driver {
	id: CodeLang;
	name: string;
	icon: React.FC<{ active?: boolean } & ElementProps<"svg">>;
	link: string;
}

export interface AppMenu {
	id: string;
	name: string;
	disabled?: boolean;
	items: AppMenuItem[];
}

export interface AppMenuItem {
	id: string;
	type: AppMenuItemType;
	name?: string;
	data?: any;
	disabled?: boolean;
	binding?: string[];
	action?: () => void;
}

export interface Monitor {
	id: string;
	type: MonitorType;
	name: string;
}

export interface MigrationDiagnosticLocation {
	column: number;
	kind: string;
	label: string;
	length: number;
	line: number;
	source: string;
	truncation: string;
}

export type MigrationDiagnosticResolution = {
	action: "ignore" | "fix";
};

export type MigrationKind =
	| "incompatible future"
	| "stored closure"
	| "all idiom"
	| "field idiom followed"
	| "function logical_and"
	| "function logical_or"
	| "function math::sqrt"
	| "function math::min"
	| "function math::max"
	| "mock value"
	| "number key ordering"
	| "id field"
	| "search index"
	| "analyze statement"
	| "record references"
	| "like operator"
	| "mtree index";

export type MigrationSeverity = "unlikely_break" | "can_break" | "will_break";

export type MigrationResourceType =
	| "kv-user"
	| "kv-access"
	| "ns-user"
	| "ns-access"
	| "db-user"
	| "db-api"
	| "db-access"
	| "db-param"
	| "db-function"
	| "db-tb-event"
	| "db-tb-index"
	| "db-tb-field"
	| "db-tb-record";

export interface MigrationDiagnosticResult {
	error: string;
	details: string;
	kind: MigrationKind;
	origin: string[];
	severity: MigrationSeverity;
	location?: MigrationDiagnosticLocation;
	resolution?: MigrationDiagnosticResolution;
}
