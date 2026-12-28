import { adapter } from "~/platform/current-adapter";

/**
 * Whether an event is the platform's command key being pressed, or a press of
 * the pointer while it is held: Command on a Mac, Control elsewhere.
 */
export function isModKey(event: Event): boolean {
	const mac = adapter.platform === "darwin";
	if (event instanceof KeyboardEvent) return event.key === (mac ? "Meta" : "Control");
	if (event instanceof MouseEvent) return mac ? event.metaKey : event.ctrlKey;
	return false;
}
