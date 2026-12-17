import {
	iconChevronUp,
	iconCombined,
	iconDataTable,
	iconEye,
	iconEyeOff,
	iconLive,
	iconQuery,
	iconRelation,
	iconRoutes,
} from "~/shared/assets/icons";
import type { Option } from "~/shared/ui/controls/option";
import type { DiagramOptions } from "./model/diagram";
import type { EmptyResultMode, ResultMode } from "./model/queries";
import type { ConnectomeSettings, SidebarMode, SyntaxTheme } from "./model/settings";

/*
 * What a person can choose for the settings that are a choice, in the words
 * the settings and the views offer them in.
 */

type Appearance = ConnectomeSettings["appearance"];

/** The zoom levels of the window and its editors, in percent. */
export const SCALE_STEPS: Option[] = [150, 125, 110, 100, 90, 75].map((scale) => ({
	label: `${scale}%`,
	value: String(scale),
}));

export const THEMES: Option<Appearance["colorScheme"]>[] = [
	{ label: "Automatic", value: "auto" },
	{ label: "Light", value: "light" },
	{ label: "Dark", value: "dark" },
];

export const SYNTAX_THEMES: Option<SyntaxTheme>[] = [
	{ label: "Default", value: "default" },
	{ label: "Vivid", value: "vivid" },
];

export const SIDEBAR_MODES: Option<SidebarMode>[] = [
	{ label: "Expandable", value: "expandable" },
	{ label: "Compact", value: "compact" },
	{ label: "Wide", value: "wide" },
];

export const ORIENTATIONS: Option<Appearance["queryOrientation"]>[] = [
	{ label: "Horizontal", value: "horizontal" },
	{ label: "Vertical", value: "vertical" },
];

export const RESULT_MODES: Option<ResultMode>[] = [
	{
		label: "Combined",
		value: "combined",
		icon: iconCombined,
		description: "Every query's rows in one list",
	},
	{
		label: "Individual",
		value: "single",
		icon: iconQuery,
		description: "One query's rows at a time",
	},
	{
		label: "Table",
		value: "table",
		icon: iconDataTable,
		description: "One query's rows as a table",
	},
	{
		label: "Graph",
		value: "graph",
		icon: iconRelation,
		description: "The records and relations found, drawn as a graph",
	},
	{
		label: "Live",
		value: "live",
		icon: iconLive,
		description: "Follow the rows a query adds, updates and removes",
	},
	{
		label: "Plan",
		value: "plan",
		icon: iconRoutes,
		description: "How the engine chose to answer, and what it read",
	},
];

export const EMPTY_RESULT_MODES: Option<EmptyResultMode>[] = [
	{
		label: "Show",
		value: "show",
		icon: iconEye,
		description: "Show queries that returned no rows",
	},
	{
		label: "Hide",
		value: "hide",
		icon: iconEyeOff,
		description: "Hide queries that returned no rows",
	},
	{
		label: "Collapse",
		value: "collapse",
		icon: iconChevronUp,
		description: "Collapse queries that returned no rows",
	},
];

export const DIAGRAM_LINKS: Option<DiagramOptions["linkMode"]>[] = [
	{ label: "Relations and event subjects", value: "all" },
	{ label: "Relations only", value: "relations" },
];

export const DIAGRAM_LINE_STYLES: Option<DiagramOptions["lineStyle"]>[] = [
	{ label: "Curved", value: "curved" },
	{ label: "Straight", value: "straight" },
];

export const DIAGRAM_NODE_CONTENT: Option<DiagramOptions["nodeContent"]>[] = [
	{ label: "Name", value: "name" },
	{ label: "Name and counts", value: "summary" },
	{ label: "Name and fields", value: "fields" },
];

export const DIAGRAM_LAYOUTS: Option<DiagramOptions["layout"]>[] = [
	{ label: "Layered, left to right", value: "right" },
	{ label: "Layered, right to left", value: "left" },
	{ label: "Layered, top to bottom", value: "down" },
	{ label: "Spaced by links", value: "spaced" },
];

export const DIAGRAM_HOVER_FOCUS: Option<DiagramOptions["hoverFocus"]>[] = [
	{ label: "Nothing", value: "none" },
	{ label: "Direct links", value: "neighbours" },
	{ label: "Chain", value: "chain" },
	{ label: "Everything connected", value: "recursive" },
];
