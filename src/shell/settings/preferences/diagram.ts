import {
	DESIGNER_HOVER_FOCUS,
	DESIGNER_LAYOUTS,
	DESIGNER_LINE_STYLES,
	DESIGNER_LINKS,
	DESIGNER_NODE_CONTENT,
} from "~/shared/config/constants";
import type { PreferenceSection } from "./model";

/** What the schema diagram draws until a project chooses otherwise. */
export const DIAGRAM: PreferenceSection = {
	id: "designer-view",
	name: "Schema diagram",
	preferences: [
		{
			id: "default-line-style",
			name: "Links",
			description: "How the schema diagram draws a link between two tables",
			control: {
				kind: "choice",
				setting: { group: "appearance", key: "defaultDiagramLineStyle" },
				options: DESIGNER_LINE_STYLES,
			},
		},
		{
			id: "default-record-link-visibility",
			name: "Links drawn",
			description: "Draw each relation's ends and each event's subjects, or relations only",
			control: {
				kind: "choice",
				setting: { group: "appearance", key: "defaultDiagramLinkMode" },
				options: DESIGNER_LINKS,
			},
		},
		{
			id: "default-relational-hover-focus",
			name: "Hovering a table lights",
			description:
				"Nothing, its direct links, the chain it starts and ends, or everything connected to it",
			control: {
				kind: "choice",
				setting: { group: "appearance", key: "defaultDiagramHoverFocus" },
				options: DESIGNER_HOVER_FOCUS,
			},
		},
		{
			id: "default-relational-layout",
			name: "Layout",
			description:
				"Layered along the links in a direction, or spaced so linked tables sit near each other",
			control: {
				kind: "choice",
				setting: { group: "appearance", key: "defaultDiagramLayout" },
				options: DESIGNER_LAYOUTS,
			},
		},
		{
			id: "default-relational-node-content",
			name: "Tables show",
			description:
				"Each table's name, its name with how many properties and query indexes it has, or a card listing its fields",
			control: {
				kind: "choice",
				setting: { group: "appearance", key: "defaultDiagramNodeContent" },
				options: DESIGNER_NODE_CONTENT,
			},
		},
	],
};
