import { desktop } from "../../../platform/current-adapter.ts";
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
} from "../../../shared/assets/icons.ts";
import { optional } from "../../../shared/lib/values.ts";
import { ask, type Command, type CommandCategory, run } from "../model";

/**
 * The Query view's commands, offered while a project is open. Those that act
 * on the editor run only while the view is `open`.
 */
export function queryCommands(open: boolean): CommandCategory {
	const editor = (command: Command): Command => ({ ...command, disabled: !open });
	return {
		name: "Query",
		commands: [
			editor({
				id: "run-query",
				name: "Run query",
				icon: iconPlay,
				binding: ["mod", "enter"],
				action: ask("run-query"),
			}),
			editor({
				id: "save-query",
				name: "Save query",
				icon: iconStarPlus,
				binding: true,
				action: ask("save-query"),
			}),
			editor({
				id: "format-query",
				name: "Format query",
				icon: iconText,
				binding: true,
				action: ask("format-query"),
			}),
			editor({
				id: "toggle-variables",
				name: "Toggle variables panel",
				icon: iconBraces,
				binding: true,
				action: ask("toggle-variables"),
			}),
			editor({
				id: "infer-variables",
				name: "Infer variables from query",
				icon: iconAutoFix,
				binding: true,
				action: ask("infer-variables"),
			}),
			{
				id: "query-saves",
				name: "View saved queries",
				icon: iconStar,
				binding: true,
				action: ask("open-saved-queries"),
			},
			{
				id: "query-history",
				name: "View query history",
				icon: iconHistory,
				binding: true,
				action: ask("open-query-history"),
			},
			{
				id: "new-query",
				name: "Create new query",
				icon: iconPlus,
				binding: ["mod", "t"],
				action: ask("new-query"),
			},
			editor({
				id: "close-query",
				name: "Close current query",
				icon: iconClose,
				binding: ["mod", "w"],
				action: ask("close-query"),
			}),
			...optional<Command>(
				desktop && {
					id: "open-query-file",
					name: "Open query file...",
					icon: iconFile,
					binding: ["mod", "o"],
					action: run(() => void desktop?.queryFiles.choose()),
				},
			),
		],
	};
}
