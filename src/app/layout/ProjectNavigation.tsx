import { Box, Divider, Menu, Stack, Text } from "@mantine/core";
import { useRouter } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import { useConfigStore } from "~/config/stores/config";
import { useSetting } from "~/config/useSetting";
import {
	PROJECT_ROUTE,
	type ProjectArea,
	type ProjectTab,
	projectAreas,
} from "~/navigation/project-menu";
import { useAbsoluteLocation } from "~/navigation/useLocation";
import { iconEye, iconEyeOff, iconHammer, iconPlay } from "~/shared/assets/icons";
import { dispatchIntent } from "~/shared/intents/intents";
import { projectOfPath } from "~/shared/lib/project-path";
import { Icon } from "~/ui/icon/Icon";
import { NavigationIcon } from "./NavigationIcon";
import { ProjectChooser } from "./ProjectChooser";

const WORKBENCH = "reasoning/workbench";
const HOME = "overview";
const anywhere = (path: string) => `/runtime/*/${path}`;

/**
 * An area of the project. A click opens it where it was last left, and resting
 * on it shows its views, each with what it is for, to open one directly. Once
 * it is chosen its views stay away until the pointer comes back to it: they
 * would lie over the tabs of the page that was just opened.
 */
function Area(props: {
	area: ProjectArea;
	compact: boolean;
	onOpen: (tab: ProjectTab) => void;
	onHide: () => void;
}) {
	const { area, compact, onOpen, onHide } = props;
	const [shown, setShown] = useState(false);
	const chosen = useRef(false);
	return (
		<Menu
			trigger="hover"
			opened={shown}
			onChange={(next) => setShown(next && !chosen.current)}
			// It opens under a passing pointer, so it never takes the focus from
			// what the person is typing in, nor hands it to the sidebar on closing.
			trapFocus={false}
			returnFocus={false}
			openDelay={250}
			closeDelay={120}
			position="right-start"
			offset={10}
			withinPortal
		>
			<Menu.Target>
				<Box
					onMouseEnter={() => {
						chosen.current = false;
					}}
				>
					<NavigationIcon
						name={area.label}
						icon={area.icon}
						match={[
							...area.tabs.map((tab) => anywhere(tab.path)),
							// A project's own address shows its Home.
							...(area.id === HOME ? [PROJECT_ROUTE.replace("$id", ":id")] : []),
						]}
						onClick={() => {
							chosen.current = true;
							setShown(false);
							onOpen(area.tabs[0]);
						}}
					/>
				</Box>
			</Menu.Target>
			<Menu.Dropdown
				maw={340}
				aria-label={`${area.label} views`}
			>
				<Menu.Label>{compact ? area.label : area.hint}</Menu.Label>
				{area.tabs.map((tab) => (
					<Menu.Item
						key={tab.path}
						leftSection={<Icon path={tab.icon} />}
						onClick={() => onOpen(tab)}
					>
						<Text
							inherit
							fw={600}
							c="bright"
						>
							{tab.label}
						</Text>
						<Text
							size="xs"
							c="dimmed"
							lineClamp={2}
						>
							{tab.hint}
						</Text>
					</Menu.Item>
				))}
				<Menu.Divider />
				<Menu.Item
					leftSection={<Icon path={iconEyeOff} />}
					onClick={onHide}
				>
					Hide from the sidebar
				</Menu.Item>
			</Menu.Dropdown>
		</Menu>
	);
}

/** Every area of a project, there to be found before one is open. */
export function ProjectNavigation({ compact }: { compact: boolean }) {
	const router = useRouter();
	const areas = useMemo(() => projectAreas(Object.values(router.routesById)), [router]);
	const [location, navigate] = useAbsoluteLocation();
	const id = projectOfPath(location);
	const project = useConfigStore((state) =>
		state.connections.find((entry) => entry.target === "runtime" && entry.id === id),
	);
	const [hidden, setHidden] = useSetting("appearance", "hiddenSidebarAreas");
	const [wanted, setWanted] = useState<ProjectTab>();
	const left = areas.filter((area) => hidden.includes(area.id));
	const workbench = areas.flatMap((area) => area.tabs).find((tab) => tab.path === WORKBENCH);

	const open = (tab: ProjectTab) => {
		if (project) navigate(`/runtime/${project.id}/${tab.path}`);
		else setWanted(tab);
	};

	return (
		<>
			<Stack
				gap={2}
				role="navigation"
				aria-label="Project areas"
			>
				<NavigationIcon
					name="Projects"
					icon={iconPlay}
					withTooltip={compact}
					onClick={() => dispatchIntent("toggle-serving")}
				/>
				{workbench && (
					<NavigationIcon
						name="Workbench"
						icon={iconHammer}
						withTooltip={compact}
						match={[anywhere(WORKBENCH)]}
						onClick={() => open(workbench)}
					/>
				)}
				<Divider my="xs" />
				{areas
					.filter((area) => !hidden.includes(area.id))
					.map((area) => (
						<Area
							key={area.id}
							area={area}
							compact={compact}
							onOpen={open}
							onHide={() => setHidden([...hidden, area.id])}
						/>
					))}
				{left.length > 0 && (
					<Menu
						position="right-start"
						withinPortal
					>
						<Menu.Target>
							<Box>
								<NavigationIcon
									name={`${left.length} hidden ${left.length === 1 ? "area" : "areas"}`}
									icon={iconEyeOff}
									withTooltip={compact}
									// The menu around it opens on the click.
									onClick={() => {}}
								/>
							</Box>
						</Menu.Target>
						<Menu.Dropdown>
							<Menu.Label>Hidden from the sidebar</Menu.Label>
							{left.map((area) => (
								<Menu.Item
									key={area.id}
									leftSection={<Icon path={iconEye} />}
									onClick={() => setHidden(hidden.filter((id) => id !== area.id))}
								>
									Show {area.label}
								</Menu.Item>
							))}
							{left.length > 1 && (
								<Menu.Item onClick={() => setHidden([])}>Show all</Menu.Item>
							)}
						</Menu.Dropdown>
					</Menu>
				)}
			</Stack>
			<ProjectChooser
				view={wanted}
				onClose={() => setWanted(undefined)}
				onOpen={(project, view) => {
					setWanted(undefined);
					navigate(`/runtime/${project}/${view.path}`);
				}}
			/>
		</>
	);
}
