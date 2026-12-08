import type { MantineColorScheme } from "@mantine/core";
import {
	iconChevronUp,
	iconCombined,
	iconDataTable,
	iconExplorer,
	iconEye,
	iconEyeOff,
	iconLive,
	iconQuery,
	iconRelation,
	iconRoutes,
} from "~/shared/assets/icons";
import type {
	DiagramAlgorithm,
	DiagramDirection,
	DiagramHoverFocus,
	DiagramLineStyle,
	DiagramLinks,
	DiagramMode,
	DiagramStrategy,
	EmptyResultMode,
	GlobalPage,
	GlobalPageInfo,
	Listable,
	Orientation,
	Protocol,
	ResultMode,
	ScaleStep,
	Selectable,
	SidebarMode,
	SyntaxTheme,
} from "../types";

export type ProtocolOption = Selectable<Protocol> & { remote: boolean };

export const MAX_HISTORY_SIZE = 50;
export const MAX_HISTORY_QUERY_LENGTH = 7500;
export const MAX_LIVE_MESSAGES = 50;
export const INSTANCE_CONFIG = "instance.json";
export const SCALE_STEPS: Selectable<ScaleStep>[] = [
	{ label: "125%", value: "125" },
	{ label: "110%", value: "110" },
	{ label: "100%", value: "100" },
	{ label: "90%", value: "90" },
	{ label: "75%", value: "75" },
];

export const THEMES: Selectable<MantineColorScheme>[] = [
	{ label: "Automatic", value: "auto" },
	{ label: "Light", value: "light" },
	{ label: "Dark", value: "dark" },
];

export const SYNTAX_THEMES: Selectable<SyntaxTheme>[] = [
	{ label: "Default", value: "default" },
	{ label: "Vivid", value: "vivid" },
];

export const RESULT_MODES: Listable<ResultMode>[] = [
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

export const EMPTY_RESULT_MODES: Listable<EmptyResultMode>[] = [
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

export const CONNECTION_PROTOCOLS: ProtocolOption[] = [
	{ label: "HTTP", value: "http", remote: true },
	{ label: "HTTPS", value: "https", remote: true },
];

export const SIDEBAR_MODES: Selectable<SidebarMode>[] = [
	{ label: "Expandable", value: "expandable" },
	{ label: "Compact", value: "compact" },
	{ label: "Wide", value: "wide" },
];

export const GLOBAL_PAGES: Record<GlobalPage, GlobalPageInfo> = {
	"/overview": {
		id: "/overview",
		name: "Overview",
		icon: iconExplorer,
	},
};

export const DESIGNER_NODE_MODES: Selectable<DiagramMode>[] = [
	{ label: "Default", value: "default" },
	{ label: "Fields", value: "fields" },
	{ label: "Summary", value: "summary" },
	{ label: "Simple", value: "simple" },
];

export const DESIGNER_DIRECTIONS: Selectable<DiagramDirection>[] = [
	{ label: "Default", value: "default" },
	{ label: "Left to right", value: "ltr" },
	{ label: "Right to left", value: "rtl" },
];

export const DESIGNER_STRATEGIES: Selectable<DiagramStrategy>[] = [
	{ label: "Network Simplex", value: "NETWORK_SIMPLEX" },
	{ label: "Brandes Koepf", value: "BRANDES_KOEPF" },
	{ label: "Linear Segments", value: "LINEAR_SEGMENTS" },
];

export const DESIGNER_LINKS: Selectable<DiagramLinks>[] = [
	{ label: "Default", value: "default" },
	{ label: "Hide record links", value: "hidden" },
	{ label: "Show record links", value: "visible" },
];

export const JSON_FILTER = {
	name: "JSON File",
	extensions: ["json"],
};

export const CSV_FILTER = {
	name: "CSV File",
	extensions: ["csv"],
};

export const ORIENTATIONS: Selectable<Orientation>[] = [
	{ label: "Horizontal", value: "horizontal" },
	{ label: "Vertical", value: "vertical" },
];

export const DESIGNER_LINE_STYLES: Selectable<DiagramLineStyle>[] = [
	{ label: "Default", value: "default" },
	{ label: "Metro", value: "metro" },
	{ label: "Straight", value: "straight" },
	{ label: "Smooth", value: "smooth" },
];

export const DESIGNER_ALGORITHMS: Selectable<DiagramAlgorithm>[] = [
	{ label: "Default", value: "default" },
	{ label: "Aligned", value: "aligned" },
	{ label: "Spaced", value: "spaced" },
];

export const DESIGNER_HOVER_FOCUS: Selectable<DiagramHoverFocus>[] = [
	{ label: "Default", value: "default" },
	{ label: "None", value: "none" },
	{ label: "Neighbours", value: "neighbours" },
	{ label: "Chain", value: "chain" },
	{ label: "Recursive", value: "recursive" },
];
