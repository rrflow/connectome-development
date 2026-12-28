import { SCALE_STEPS, SIDEBAR_MODES, SYNTAX_THEMES, THEMES } from "../../../config/options.ts";
import type { PreferenceSection } from "./model";

/** The window, its look, and how Connectome behaves everywhere. */
export const GENERAL: PreferenceSection[] = [
	{
		id: "window",
		name: "Window",
		preferences: [
			{
				id: "always-on-top",
				name: "Always on top",
				description: "Keep the window above all other windows",
				desktop: true,
				control: { kind: "toggle", setting: { group: "behavior", key: "windowPinned" } },
			},
			{
				id: "window-scale",
				name: "Window scale",
				description: "The zoom level of the window",
				desktop: true,
				control: {
					kind: "step",
					setting: { group: "appearance", key: "windowScale" },
					options: SCALE_STEPS,
				},
			},
		],
	},
	{
		id: "appearance",
		name: "Appearance",
		preferences: [
			{
				id: "theme",
				name: "Theme",
				description: "Light, dark, or as your system is set",
				flag: "themes",
				control: {
					kind: "choice",
					setting: { group: "appearance", key: "colorScheme" },
					options: THEMES,
				},
			},
			{
				id: "accent",
				name: "Colors",
				description: "Teal and orange, or the violet Connectome started with",
				control: {
					kind: "choice",
					setting: { group: "appearance", key: "accent" },
					options: [
						{ label: "Teal and orange", value: "teal" },
						{ label: "Violet", value: "violet" },
					],
				},
			},
			{
				id: "syntax-theme",
				name: "Syntax theme",
				description: "The colors of highlighted code",
				flag: "syntax_themes",
				control: {
					kind: "choice",
					setting: { group: "appearance", key: "syntaxTheme" },
					options: SYNTAX_THEMES,
				},
			},
			{
				id: "editor-scale",
				name: "Editor scale",
				description: "The zoom level of all code editors",
				control: {
					kind: "step",
					setting: { group: "appearance", key: "editorScale" },
					options: SCALE_STEPS,
				},
			},
			{
				id: "disable-animations",
				name: "Disable animations",
				description: "Show every change at once, without movement",
				control: {
					kind: "toggle",
					setting: { group: "appearance", key: "disableAnimations" },
				},
			},
		],
	},
	{
		id: "behavior",
		name: "Behavior",
		preferences: [
			{
				id: "enter-confirms",
				name: "Enter to confirm",
				description: "Use enter to confirm actions in confirmation windows",
				control: { kind: "toggle", setting: { group: "behavior", key: "enterConfirms" } },
			},
		],
	},
	{
		id: "connection",
		name: "Connection",
		preferences: [
			{
				id: "record-diagnostics",
				name: "Record calls",
				description:
					"Keep each request this window sends to the engine, with its timing and outcome, under Activity > Calls from this window",
				control: {
					kind: "toggle",
					setting: { group: "behavior", key: "recordDiagnostics" },
				},
			},
			{
				id: "diagnostics-history-size",
				name: "Calls kept",
				description: "How many of the latest calls the log keeps (10 to 10,000)",
				control: {
					kind: "number",
					setting: { group: "behavior", key: "diagnosticsHistorySize" },
					min: 10,
					max: 10_000,
				},
			},
		],
	},
	{
		id: "sidebar",
		name: "Sidebar",
		preferences: [
			{
				id: "sidebar-appearance",
				name: "Sidebar appearance",
				description: "How wide the sidebar is, and whether it opens as you reach it",
				control: {
					kind: "choice",
					setting: { group: "appearance", key: "sidebarMode" },
					options: SIDEBAR_MODES,
				},
			},
		],
	},
];
