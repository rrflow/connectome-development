import { ActionBar } from "~/components/ActionBar";
import { SidebarToggle } from "~/components/SidebarToggle";
import { Spacer } from "~/components/Spacer";

/**
 * The window toolbar. Every project's engine state is shown inside the
 * project's own views; the toolbar carries only window-level actions.
 */
export function ConnectomeToolbar() {
	return (
		<>
			<SidebarToggle />
			<Spacer />
			<ActionBar />
		</>
	);
}
