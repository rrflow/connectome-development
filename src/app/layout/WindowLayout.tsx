import { Box, Drawer, Flex, Group, Stack } from "@mantine/core";
import { Outlet } from "@tanstack/react-router";
import { useLayoutEffect } from "react";
import { TopGlow } from "~/app/layout/TopGlow";
import { useInterfaceStore } from "~/config/stores/interface";
import { useSetting } from "~/config/useSetting";
import { useAbsoluteLocation } from "~/navigation/useLocation";
import { adapter, isDesktop } from "~/platform/current-adapter";
import { ProjectsWindow } from "~/shell/projects/ProjectsWindow";
import { TitleBar } from "~/shell/title-bar/TitleBar";
import { Spacer } from "~/ui/layout/Spacer";
import classes from "./layout.module.scss";
import { Sidebar } from "./Sidebar";
import { SidebarToggle } from "./SidebarToggle";

/** The room the sidebar takes beside the page, in pixels. */
const BESIDE = { wide: 215, narrow: 74 };

/**
 * The window toolbar. Every project's engine state is shown inside the
 * project's own views; the toolbar carries only window-level actions.
 */
function Toolbar() {
	const [location] = useAbsoluteLocation();
	return (
		<Group
			className={classes.toolbar}
			data-workspace={location.startsWith("/runtime/") || undefined}
			pos="absolute"
			inset="0 0 auto 0"
			gap="md"
			wrap="nowrap"
		>
			<SidebarToggle />
			<Spacer />
			{adapter.isServeSupported && <ProjectsWindow />}
		</Group>
	);
}

/** The frame every page is shown in. */
export function WindowLayout() {
	const overlaid = useInterfaceStore((state) => state.overlaySidebar);
	const setOverlaid = useInterfaceStore((state) => state.setOverlaySidebar);
	const title = useInterfaceStore((state) => state.title);
	const [mode] = useSetting("appearance", "sidebarMode");
	const [location] = useAbsoluteLocation();
	const mac = adapter.platform === "darwin";
	const beside = mode === "wide" ? BESIDE.wide : BESIDE.narrow;

	// On the page itself, because dialogs are drawn outside this frame.
	useLayoutEffect(() => {
		const { style } = document.body;
		style.setProperty("--sidebar-offset", `${beside}px`);
		style.setProperty("--titlebar-offset", `${adapter.titlebarOffset}px`);
	}, [beside]);

	return (
		<Box
			className={classes.frame}
			bg="var(--mantine-color-body)"
		>
			{isDesktop && !mac && <TitleBar />}
			<Flex
				flex={1}
				direction="column"
				pos="relative"
			>
				<Sidebar mode={mode} />
				<Flex
					className={classes.page}
					direction="column"
					flex={1}
				>
					{isDesktop && mac && (
						<Flex
							className={classes.title}
							data-tauri-drag-region
							justify="center"
							align="center"
						>
							{title}
						</Flex>
					)}
					<Stack
						className={classes.content}
						flex={1}
						pos="relative"
						gap="lg"
					>
						{!location.startsWith("/runtime/") && <TopGlow />}
						<Toolbar />
						<Outlet />
					</Stack>
				</Flex>
			</Flex>
			<Drawer
				withCloseButton={false}
				opened={overlaid}
				onClose={() => setOverlaid(false)}
				size={BESIDE.wide}
			>
				<Sidebar mode="fill" />
			</Drawer>
		</Box>
	);
}
