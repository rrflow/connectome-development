import type { ReactNode } from "react";
import { useKeybindListener } from "~/shell/components/App/hooks/input";

/** The embedded runner's keyboard shortcuts, from the commands the screen provides. */
export function KeybindListener(): ReactNode {
	useKeybindListener();
	return null;
}
