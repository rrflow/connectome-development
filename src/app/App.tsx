import { Frame } from "~/app/frame/Frame";
import { adapter, isDesktop } from "~/platform/current-adapter";
import { CommandPalette } from "~/shell/finder/CommandPalette";
import { ProjectFinder } from "~/shell/finder/ProjectFinder";
import { useNativeMenuBar } from "~/shell/menu/native-menu";
import { ServingConsole } from "~/shell/notices/ServingConsole";
import { UpdateNotice } from "~/shell/notices/UpdateNotice";
import { Settings } from "~/shell/settings/Settings";
import { HighlightModal } from "~/shell/tools/Highlight";
import { useCommandKeys, useModifierMark } from "~/shell/window/keyboard";
import { useLinkedViews, useRememberedLocation } from "~/shell/window/location";
import { useWindowControls } from "~/shell/window/scale";
import { useWindowTitle } from "~/shell/window/title";
import { WindowLayout } from "./layout/WindowLayout";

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
	<Frame>
		<WindowBehavior />
		{isDesktop && adapter.platform === "darwin" && <NativeMenuBar />}
		<WindowLayout />
		<Settings />
		<ProjectFinder />
		<CommandPalette />
		<ServingConsole />
		<HighlightModal />
		{isDesktop && <UpdateNotice />}
	</Frame>
);
