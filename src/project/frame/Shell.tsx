import { Badge, Box, Button, ScrollArea, Stack, Tooltip, UnstyledButton } from "@mantine/core";
import { useRouter } from "@tanstack/react-router";
import { type ReactNode, useMemo, useState } from "react";
import { useMenuCounts } from "~/app/router/menu-counts";
import { areaOf, type ProjectTab, projectAreas } from "~/app/router/project-menu";
import { InspectorContext } from "~/shared/ui/inspector/inspector-context";
import { GuideProvider } from "../guides/Engine";
import classes from "../style.module.scss";

export interface WorkspaceShellProps {
	project: string;
	route: string;
	onOpen: (route: string) => void;
	/** Before the tabs: which project this is. */
	switcher: ReactNode;
	/** After the tabs: how it is reached, and help. */
	status: ReactNode;
	children: ReactNode;
}

function AreaTab(props: { tab: ProjectTab; count?: number; active: boolean; onOpen: () => void }) {
	const { tab, count, active } = props;
	return (
		<Tooltip
			label={tab.hint}
			// The open view speaks for itself; its tab would only cover it.
			disabled={active}
			openDelay={500}
			multiline
			w={240}
		>
			<UnstyledButton
				role="tab"
				className={classes.areaTab}
				data-active={active || undefined}
				aria-selected={active}
				aria-label={tab.label}
				onClick={props.onOpen}
			>
				{tab.label}
				{count !== undefined && (
					<Badge
						aria-hidden
						ml={6}
						size="xs"
						color="slate"
					>
						{count}
					</Badge>
				)}
			</UnstyledButton>
		</Tooltip>
	);
}

/**
 * One bar over the work: the project, the open area's tabs, and the state of
 * its engine. The sidebar owns the areas; both read the same route tree. The
 * work pane and the details beside it each scroll by themselves.
 */
export function WorkspaceShell(props: WorkspaceShellProps) {
	const { project, route, onOpen, children } = props;
	const router = useRouter();
	const areas = useMemo(() => projectAreas(Object.values(router.routesById)), [router]);
	const area = areaOf(areas, route) ?? areas[0];
	const counts = useMenuCounts((state) => (state.project === project ? state.counts : undefined));
	const [target, setTarget] = useState<HTMLElement | null>(null);
	const [detailed, setDetailed] = useState(true);
	const [presented, setPresented] = useState(0);
	const inspector = useMemo(
		() => ({
			target,
			close: () => setDetailed(false),
			present: () => {
				setPresented((count) => count + 1);
				return () => setPresented((count) => count - 1);
			},
		}),
		[target],
	);

	return (
		<GuideProvider
			route={route}
			onOpen={onOpen}
		>
			<Box
				flex={1}
				pos="relative"
				miw={0}
			>
				<div className={classes.workspace}>
					<div className={classes.workspaceTop}>
						{props.switcher}
						<div
							role="tablist"
							aria-label={`${area?.label ?? "Project"} views`}
							className={classes.areaTabs}
						>
							{area?.tabs.map((tab) => (
								<AreaTab
									key={tab.path}
									tab={tab}
									count={tab.count && counts?.[tab.count]}
									active={tab.path === route}
									onOpen={() => onOpen(tab.path)}
								/>
							))}
						</div>
						{!detailed && presented > 0 && (
							<Button
								size="compact-xs"
								variant="subtle"
								onClick={() => setDetailed(true)}
							>
								Show details
							</Button>
						)}
						{props.status}
					</div>
					<div className={classes.workspaceBody}>
						<div className={classes.workspacePane}>
							<ScrollArea
								key={route}
								pos="absolute"
								inset={0}
								type="scroll"
								scrollbars="y"
							>
								<InspectorContext.Provider value={inspector}>
									<Stack
										px="md"
										pt="sm"
										pb="xl"
									>
										{children}
									</Stack>
								</InspectorContext.Provider>
							</ScrollArea>
						</div>
						<aside
							ref={setTarget}
							aria-label="Details"
							className={classes.inspector}
							data-closed={!detailed || undefined}
						/>
					</div>
				</div>
			</Box>
		</GuideProvider>
	);
}
