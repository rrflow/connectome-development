import { Box, Group, Image, ScrollArea, Stack, Text, UnstyledButton } from "@mantine/core";
import clsx from "clsx";
import { useState } from "react";
import { NavigationIcon } from "~/components/NavigationIcon";
import { Shortcut } from "~/components/Shortcut";
import { Spacer } from "~/components/Spacer";
import { useSetting } from "~/hooks/app/config";
import { useAbsoluteLocation } from "~/hooks/app/routing";
import { useAvailablePages } from "~/hooks/connection/connection";
import { iconChevronRight, iconCog, iconSearch } from "~/shared/assets/icons";
import { pictoBrain } from "~/shared/assets/pictograms";
import type { SidebarMode } from "~/shared/types";
import { dispatchIntent } from "~/shared/util/platform/intents";
import { isMobile } from "~/shared/util/text/helpers";
import { useInterfaceStore } from "~/shell/stores/interface";
import { ProjectNavigation } from "./project-navigation";
import classes from "./style.module.scss";

const HOME = "/overview";

const Brand = ({ onClick }: { onClick: () => void }) => (
	<UnstyledButton
		aria-label="Open the overview"
		onClick={onClick}
	>
		<Group
			gap="sm"
			wrap="nowrap"
		>
			<Image
				my={-9}
				src={pictoBrain}
				w={42}
			/>
			<Box className={classes.brand}>
				<Text
					className={classes.name}
					fw={750}
					lh={1}
				>
					CONNECTOME
				</Text>
				<Text
					className={classes.role}
					fw={650}
					lh={1.5}
				>
					RRFLOW CONTROL SURFACE
				</Text>
			</Box>
		</Group>
	</UnstyledButton>
);

export interface SidebarProps {
	/** `fill` is the sidebar as a drawer, over the page of a narrow window. */
	mode: SidebarMode;
}

/** The overview, the open project's areas, and what belongs to every page. */
export function Sidebar({ mode }: SidebarProps) {
	const [, navigate] = useAbsoluteLocation();
	const [, setMode] = useSetting("appearance", "sidebarMode");
	const overview = useAvailablePages()[HOME];
	const update = useInterfaceStore((state) => state.availableUpdate);
	const hideDrawer = () => useInterfaceStore.getState().setOverlaySidebar(false);
	// It stops widening under the pointer once something in it was chosen.
	const [widens, setWidens] = useState(true);
	const narrow = mode === "compact" || mode === "expandable";
	const item = {
		onMouseEnter: () => setWidens(true),
		withTooltip: mode === "compact",
	};

	const goHome = () => {
		setWidens(false);
		navigate(HOME);
	};

	return (
		<ScrollArea
			component="aside"
			scrollbars="y"
			type="auto"
			pos="fixed"
			inset="0 auto 0 0"
			bg="var(--mantine-color-body)"
			visibleFrom={mode === "fill" ? undefined : "md"}
			onMouseEnter={() => setWidens(true)}
			className={clsx(
				classes.sidebar,
				narrow && classes.narrow,
				mode === "fill" && classes.fill,
				mode === "expandable" && widens && classes.widens,
			)}
		>
			<Stack
				className={classes.contents}
				gap={22}
				px={16}
			>
				<Brand
					onClick={() => {
						goHome();
						hideDrawer();
					}}
				/>
				<Stack
					component="nav"
					gap="sm"
					pb={18}
					flex={1}
				>
					{overview && (
						<NavigationIcon
							name={overview.name}
							icon={overview.icon}
							match={[overview.id, ...(overview.aliases ?? [])]}
							onClick={goHome}
							{...item}
						/>
					)}
					{narrow && (
						<NavigationIcon
							name="Show navigation labels"
							icon={iconChevronRight}
							withTooltip
							onClick={() => setMode("wide")}
						/>
					)}
					<ProjectNavigation compact={narrow} />
					<Spacer />
					<NavigationIcon
						name={
							<Group wrap="nowrap">
								Search
								{!isMobile() && <Shortcut value={["mod", "K"]} />}
							</Group>
						}
						icon={iconSearch}
						onClick={() => dispatchIntent("open-command-palette")}
						{...item}
					/>
					<NavigationIcon
						name="Settings"
						icon={iconCog}
						indicator={update !== null}
						onClick={() => dispatchIntent("open-settings")}
						{...item}
					/>
				</Stack>
			</Stack>
		</ScrollArea>
	);
}
