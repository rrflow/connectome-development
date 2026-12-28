import { EMPTY_RESULT_MODES, ORIENTATIONS, RESULT_MODES } from "../../../config/options.ts";
import type { PreferenceSection } from "./model";

/** Every code editor, and the Query view. */
export const EDITORS: PreferenceSection[] = [
	{
		id: "editors",
		name: "Editors",
		preferences: [
			{
				id: "suggest-table-names",
				name: "Suggest families and kinds",
				description: "Offer record:, relation: and the schema's kinds as you type a source",
				control: { kind: "toggle", setting: { group: "behavior", key: "tableSuggest" } },
			},
			{
				id: "suggest-param-names",
				name: "Suggest parameter names",
				description: "Offer the $names your variables give a value as you type $",
				control: { kind: "toggle", setting: { group: "behavior", key: "variableSuggest" } },
			},
			{
				id: "auto-collapse-depth",
				name: "Auto-collapse depth",
				description: "Fold objects and arrays from this depth on (0 folds none)",
				control: {
					kind: "number",
					setting: { group: "appearance", key: "autoCollapseDepth" },
					min: 0,
				},
			},
		],
	},
	{
		id: "line-numbers",
		name: "Line numbers",
		preferences: [
			{
				id: "query-editor",
				name: "Query editor",
				description: "Show line numbers in the query view editor",
				control: {
					kind: "toggle",
					setting: { group: "appearance", key: "queryLineNumbers" },
				},
			},
			{
				id: "record-inspector",
				name: "Record inspector",
				description: "Show line numbers in the record editor's contents",
				control: {
					kind: "toggle",
					setting: { group: "appearance", key: "inspectorLineNumbers" },
				},
			},
		],
	},
	{
		id: "query-view",
		name: "Query view",
		preferences: [
			{
				id: "default-result-mode",
				name: "Default result mode",
				description: "How a new query shows its results",
				control: {
					kind: "choice",
					setting: { group: "appearance", key: "defaultResultMode" },
					options: RESULT_MODES,
				},
			},
			{
				id: "empty-results-mode",
				name: "Default empty-result display",
				description: "How the combined view shows a query that returned no rows",
				control: {
					kind: "choice",
					setting: { group: "appearance", key: "defaultEmptyResultMode" },
					options: EMPTY_RESULT_MODES,
				},
			},
			{
				id: "orientation",
				name: "Orientation",
				description: "Whether the results are below the query or beside it",
				control: {
					kind: "choice",
					setting: { group: "appearance", key: "queryOrientation" },
					options: ORIENTATIONS,
				},
			},
			{
				id: "query-selection-execution",
				name: "Execute selection",
				description: "Run only the part of a query that is selected",
				control: {
					kind: "toggle",
					setting: { group: "behavior", key: "querySelectionExecution" },
				},
			},
			{
				id: "query-selection-execution-warning",
				name: "Execute selection warning",
				description: "Say so when only the selected part of a query will run",
				control: {
					kind: "toggle",
					setting: { group: "behavior", key: "querySelectionExecutionWarning" },
				},
			},
			{
				id: "query-validation",
				name: "Query validation",
				description: "Mark what the engine would refuse as you type",
				control: {
					kind: "toggle",
					setting: { group: "behavior", key: "queryErrorChecker" },
				},
			},
			{
				id: "quick-query-closing",
				name: "Quick query closing",
				description: "Show a query's close button when the pointer is on it",
				control: {
					kind: "toggle",
					setting: { group: "behavior", key: "queryQuickClose" },
				},
			},
		],
	},
];
