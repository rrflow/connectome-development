import type { Update } from "@tauri-apps/plugin-updater";
import { create } from "zustand";
import type { ColorScheme } from "~/shared/types";

export type InterfaceStore = {
	title: string;
	colorScheme: ColorScheme;
	availableUpdate: null | Update;
	showAvailableUpdate: boolean;
	showTableCreator: boolean;
	showAccessSignup: boolean;
	showChangelogAlert: boolean;
	hasReadChangelog: boolean;
	overlaySidebar: boolean;
	docsTable: string;

	setWindowTitle: (title: string) => void;
	setColorScheme: (colorScheme: ColorScheme) => void;
	setAvailableUpdate: (update: Update, alert: boolean) => void;
	hideAvailableUpdate: () => void;
	openTableCreator: () => void;
	closeTableCreator: () => void;
	openAccessSignup: () => void;
	closeAccessSignup: () => void;
	showChangelog: () => void;
	readChangelog: () => void;
	setOverlaySidebar: (overlaySidebar: boolean) => void;
	setDocsTable: (table: string) => void;
};

export const useInterfaceStore = create<InterfaceStore>((set) => ({
	title: "",
	colorScheme: "dark",
	availableUpdate: null,
	showAvailableUpdate: false,
	showConnectionEditor: false,
	isCreatingConnection: false,
	editingConnectionId: "",
	showTableCreator: false,
	showAccessSignup: false,
	showChangelogAlert: false,
	hasReadChangelog: false,
	showQueryVariables: false,
	showGraphqlVariables: false,
	overlaySidebar: false,
	docsTable: "",

	setWindowTitle: (title) => set(() => ({ title })),

	setColorScheme: (colorScheme) =>
		set(() => ({
			colorScheme,
		})),

	setAvailableUpdate: (availableUpdate, showAvailableUpdate) =>
		set(() => ({
			availableUpdate,
			showAvailableUpdate,
		})),

	hideAvailableUpdate: () =>
		set(() => ({
			showAvailableUpdate: false,
		})),

	openTableCreator: () =>
		set(() => ({
			showTableCreator: true,
		})),

	closeTableCreator: () =>
		set(() => ({
			showTableCreator: false,
		})),

	openAccessSignup: () =>
		set(() => ({
			showAccessSignup: true,
		})),

	closeAccessSignup: () =>
		set(() => ({
			showAccessSignup: false,
		})),

	showChangelog: () =>
		set(() => ({
			showChangelogAlert: true,
		})),

	readChangelog: () =>
		set(() => ({
			hasReadChangelog: true,
		})),

	setOverlaySidebar: (overlaySidebar) =>
		set(() => ({
			overlaySidebar,
		})),

	setDocsTable: (docsTable) => set(() => ({ docsTable })),
}));
