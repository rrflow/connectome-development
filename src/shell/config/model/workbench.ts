/*
 * What a project's workbench keeps: its notes, its templates with their steps
 * and learning events, and the files and folders it is linked to. All of it is
 * a person's own and stays in this window's configuration; the engine is told
 * nothing of it.
 */
import { type } from "arktype";

const Definition = type({
	id: "string",
	name: "string",
	description: "string = ''",
	createdAtUnixMs: "number = 0",
	updatedAtUnixMs: "number = 0",
});

const Receipt = type({
	id: "string",
	workbenchId: "string",
	kind: "'testing' | 'reverse-engineering' | 'optimization' | 'release-update'",
	intent: "string",
	context: "string",
	diagnostics: "string",
	recordedAtUnixMs: "number",
});

const TemplateStep = type({
	id: "string",
	title: "string",
	detail: "string",
	route: "string",
	"linkedPathId?": "string",
});

const LearningAction = type({
	id: "string",
	name: "'navigate-route' | 'refresh-storage-signals' | 'refresh-governed-flights' | 'open-workbench' | 'capture-runtime-receipt'",
	label: "string",
	"payload?": "string",
});

const LearningTrigger = type({
	id: "string",
	kind: "'manual' | 'cold-signal' | 'linked-path-missing' | 'governed-flights-available'",
	description: "string",
});

const LearningEvent = type({
	id: "string",
	kind: "'did-you-know' | 'knowledge-drop' | 'factoid'",
	mode: "'passive' | 'interactive'",
	title: "string",
	body: "string",
	component: "'card' | 'alert' | 'badge'",
	"route?": "string",
	/** Asked about unless it says otherwise. */
	requiresOperatorSignoff: "boolean = true",
	triggers: LearningTrigger.array().default(() => []),
	actions: LearningAction.array().default(() => []),
	catamorphismTarget: "string",
	catamorphismNote: "string",
});

export const DatasetTemplate = type({
	id: "string",
	name: "string",
	description: "string = ''",
	schema: "string = ''",
	skills: type("string[]").default(() => []),
	researchReferences: type("string[]").default(() => []),
	minimumRequirements: type("string[]").default(() => []),
	filePatterns: type("string[]").default(() => []),
	folderPatterns: type("string[]").default(() => []),
	createdAtUnixMs: "number = 0",
	updatedAtUnixMs: "number = 0",
	steps: TemplateStep.array().default(() => []),
	learningEvents: LearningEvent.array().default(() => []),
});

const LinkedPath = type({
	id: "string",
	label: "string",
	path: "string",
	kind: "'file' | 'directory'",
	status: "'unknown' | 'available' | 'missing' | 'disconnected' | 'error' = 'unknown'",
	"lastCheckedAtUnixMs?": "number",
	"lastConnectedAtUnixMs?": "number",
	"message?": "string",
});

const RemoteSource = type({
	id: "string",
	label: "string",
	provider: "'google-drive' | 'google-docs-relay'",
	mode: "'import' | 'rag' | 'tests' | 'mixed'",
	url: "string",
	"relayUrl?": "string",
	"note?": "string",
	status: "'configured' | 'needs-auth' | 'offline'",
	createdAtUnixMs: "number",
	updatedAtUnixMs: "number",
});

export const WorkbenchState = type({
	workbenches: Definition.array().default(() => []),
	"activeWorkbenchId?": "string",
	receipts: Receipt.array().default(() => []),
	templates: DatasetTemplate.array().default(() => []),
	linkedPaths: LinkedPath.array().default(() => []),
	"remoteSources?": RemoteSource.array(),
});

export type WorkbenchDefinition = typeof Definition.infer;
export type WorkbenchReceipt = typeof Receipt.infer;
export type WorkbenchRunKind = WorkbenchReceipt["kind"];
export type WorkbenchTemplateStep = typeof TemplateStep.infer;
export type WorkbenchLearningAction = typeof LearningAction.infer;
export type WorkbenchLearningActionName = WorkbenchLearningAction["name"];
export type WorkbenchLearningTrigger = typeof LearningTrigger.infer;
export type WorkbenchLearningTriggerKind = WorkbenchLearningTrigger["kind"];
export type WorkbenchLearningEvent = typeof LearningEvent.infer;
export type WorkbenchLearningEventKind = WorkbenchLearningEvent["kind"];
export type WorkbenchLearningEventMode = WorkbenchLearningEvent["mode"];
export type WorkbenchDatasetTemplate = typeof DatasetTemplate.infer;
export type WorkbenchLinkedPath = typeof LinkedPath.infer;
export type WorkbenchRemoteSource = typeof RemoteSource.infer;
export type WorkbenchRemoteSourceProvider = WorkbenchRemoteSource["provider"];
export type WorkbenchRemoteSourceMode = WorkbenchRemoteSource["mode"];
export type ConnectionWorkbenchState = typeof WorkbenchState.infer;
