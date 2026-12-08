import type { Update } from "@tauri-apps/plugin-updater";
import { create } from "zustand";
import type { ColorScheme } from "~/shared/types";

export type InterfaceStore = {
	title: string;
	colorScheme: ColorScheme;
	availableUpdate: null | Update;
	showAvailableUpdate: boolean;
	overlaySidebar: boolean;

	setWindowTitle: (title: string) => void;
	setColorScheme: (colorScheme: ColorScheme) => void;
	setAvailableUpdate: (update: Update, alert: boolean) => void;
	hideAvailableUpdate: () => void;
	setOverlaySidebar: (overlaySidebar: boolean) => void;
};

export const useInterfaceStore = create<InterfaceStore>((set) => ({
	title: "",
	colorScheme: "dark",
	availableUpdate: null,
	showAvailableUpdate: false,
	overlaySidebar: false,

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

	setOverlaySidebar: (overlaySidebar) =>
		set(() => ({
			overlaySidebar,
		})),
}));
