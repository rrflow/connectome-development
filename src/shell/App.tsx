import { Scaffold } from "~/components/Scaffold";
import { adapter, isDesktop } from "~/platform";
import { ConnectomeScreen } from "~/screens/connectome";
import { CommandPalette } from "./finder/CommandPalette";
import { ProjectFinder } from "./finder/ProjectFinder";
import { useNativeMenuBar } from "./menu/native-menu";
import { ServingConsole } from "./notices/ServingConsole";
import { UpdateNotice } from "./notices/UpdateNotice";
import { Settings } from "./settings";
import { HighlightModal } from "./tools/highlight";
import { useCommandKeys, useModifierMark } from "./window/keyboard";
import { useLinkedViews, useRememberedLocation } from "./window/location";
import { useWindowControls } from "./window/scale";
import { useWindowTitle } from "./window/title";

/** What the whole window does, whichever view is open. */
function WindowBehavior() {
	useModifierMark();
	useCommandKeys();
	useWindowControls();
	useWindowTitle();
	useLinkedViews();
	useRememberedLocation();
	return null;
}

/** macOS draws the menus itself; the title bar has them everywhere else. */
function NativeMenuBar() {
	useNativeMenuBar();
	return null;
}

export const App = () => (
	<Scaffold>
		<WindowBehavior />
		{isDesktop && adapter.platform === "darwin" && <NativeMenuBar />}
		<ConnectomeScreen />
		<Settings />
		<ProjectFinder />
		<CommandPalette />
		<ServingConsole />
		<HighlightModal />
		{isDesktop && <UpdateNotice />}
	</Scaffold>
);
