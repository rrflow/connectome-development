import { useLayoutEffect, useState } from "react";
import { useSetting } from "~/shell/config/useSetting";
import { useInterfaceStore } from "~/shell/stores/interface";

/** The two looks; what the system is set to is one of them too. */
export type ColorScheme = "light" | "dark";

/** The look on screen now: light or dark. */
export const useTheme = (): ColorScheme => useInterfaceStore((state) => state.colorScheme);

export const useIsLight = () => useTheme() === "light";

/** The same, for code that draws outside a component. */
export const getIsLight = () => useInterfaceStore.getState().colorScheme === "light";

const SYSTEM_LIGHT = "(prefers-color-scheme: light)";

function useSystemScheme(): ColorScheme {
	const [light, setLight] = useState(() => window.matchMedia(SYSTEM_LIGHT).matches);
	useLayoutEffect(() => {
		const query = window.matchMedia(SYSTEM_LIGHT);
		const changed = () => setLight(query.matches);
		query.addEventListener("change", changed);
		return () => query.removeEventListener("change", changed);
	}, []);
	return light ? "light" : "dark";
}

/** Puts the look a person chose on the window, or the system's when they leave it to it. */
export function useChosenLook(): ColorScheme {
	const [accent] = useSetting("appearance", "accent");
	const [chosen] = useSetting("appearance", "colorScheme");
	const system = useSystemScheme();
	const scheme = chosen === "auto" ? system : chosen;

	useLayoutEffect(() => {
		document.documentElement.dataset.accent = accent;
	}, [accent]);
	useLayoutEffect(() => useInterfaceStore.getState().setColorScheme(scheme), [scheme]);

	return useTheme();
}
