import type { Update } from "@tauri-apps/plugin-updater";
import { create } from "zustand";
import type { ColorScheme } from "~/shared/ui/theme/useColorScheme";

/** What this window shows now. Nothing here is saved. */
interface InterfaceState {
	title: string;
	colorScheme: ColorScheme;
	availableUpdate: Update | null;
	/** Whether the update is offered in the corner, until it is hidden. */
	showAvailableUpdate: boolean;
	/** Whether the sidebar is open over the page, in a narrow window. */
	overlaySidebar: boolean;
}

interface InterfaceActions {
	setWindowTitle: (title: string) => void;
	setColorScheme: (colorScheme: ColorScheme) => void;
	setAvailableUpdate: (update: Update, alert: boolean) => void;
	hideAvailableUpdate: () => void;
	setOverlaySidebar: (overlaySidebar: boolean) => void;
}

export const useInterfaceStore = create<InterfaceState & InterfaceActions>((set) => ({
	title: "",
	colorScheme: "dark",
	availableUpdate: null,
	showAvailableUpdate: false,
	overlaySidebar: false,

	setWindowTitle: (title) => set({ title }),
	setColorScheme: (colorScheme) => set({ colorScheme }),
	setAvailableUpdate: (availableUpdate, showAvailableUpdate) =>
		set({ availableUpdate, showAvailableUpdate }),
	hideAvailableUpdate: () => set({ showAvailableUpdate: false }),
	setOverlaySidebar: (overlaySidebar) => set({ overlaySidebar }),
}));
