import { adapter } from "~/adapter";
import type { DesktopAdapter } from "~/adapter/desktop";
import {
	iconAutoFix,
	iconBraces,
	iconClose,
	iconFile,
	iconHistory,
	iconPlay,
	iconPlus,
	iconStar,
	iconStarPlus,
	iconText,
} from "~/shared/assets/icons";
import { optional } from "~/shared/util/text/helpers";
import { intent, launch } from "./actions";
import type { CommandCategory } from "./types";

/**
 * The Query view's commands, offered while a project is open. Those that act
 * on the editor work only while the Query view is in view.
 */
export function queryCommands(isQuery: boolean, isDesktop: boolean): CommandCategory {
	return {
		name: "Query",
		commands: [
			{
				id: "run-query",
				name: "Run query",
				icon: iconPlay,
				binding: ["mod", "enter"],
				action: intent("run-query"),
				disabled: !isQuery,
			},
			{
				id: "save-query",
				name: "Save query",
				icon: iconStarPlus,
				binding: true,
				action: intent("save-query"),
				disabled: !isQuery,
			},
			{
				id: "format-query",
				name: "Format query",
				icon: iconText,
				binding: true,
				action: intent("format-query"),
				disabled: !isQuery,
			},
			{
				id: "toggle-variables",
				name: "Toggle variables panel",
				icon: iconBraces,
				binding: true,
				action: intent("toggle-variables"),
				disabled: !isQuery,
			},
			{
				id: "infer-variables",
				name: "Infer variables from query",
				icon: iconAutoFix,
				binding: true,
				action: intent("infer-variables"),
				disabled: !isQuery,
			},
			{
				id: "query-saves",
				name: "View saved queries",
				icon: iconStar,
				binding: true,
				action: intent("open-saved-queries"),
			},
			{
				id: "query-history",
				name: "View query history",
				icon: iconHistory,
				binding: true,
				action: intent("open-query-history"),
			},
			{
				id: "new-query",
				name: "Create new query",
				icon: iconPlus,
				binding: ["mod", "t"],
				action: intent("new-query"),
			},
			{
				id: "close-query",
				name: "Close current query",
				icon: iconClose,
				binding: ["mod", "w"],
				action: intent("close-query"),
				disabled: !isQuery,
			},
			...optional(
				isDesktop && {
					id: "open-query-file",
					name: "Open query file...",
					icon: iconFile,
					binding: ["mod", "o"],
					action: launch(() => {
						(adapter as DesktopAdapter).openQueryFile();
					}),
				},
			),
		],
	};
}
