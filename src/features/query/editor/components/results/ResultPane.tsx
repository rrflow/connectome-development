import { Button, Center, Stack, Text } from "@mantine/core";
import { type ComponentType, useLayoutEffect, useState } from "react";
import { iconLive, iconQuery } from "~/shared/assets/icons";
import { Icon } from "~/shared/ui/icon/Icon";
import { ContentPane } from "~/shared/ui/layout/ContentPane";
import type { QueryTab, ResultMode } from "~/shell/config/model/queries";
import { useConfigStore } from "~/shell/stores/config";
import { useQueryWorkspace } from "../../hooks/useQueryWorkspace";
import { type QueryRun, useIsLive, useQueryResults } from "../../state/results";
import { PlanPreview } from "../plan/PlanPreview";
import { CombinedPreview } from "./CombinedPreview";
import { GraphPreview } from "./GraphPreview";
import { IndividualPreview } from "./IndividualPreview";
import { LivePreview } from "./LivePreview";
import type { PreviewProps } from "./preview";
import { ResultControls } from "./ResultControls";
import { TablePreview } from "./TablePreview";

const PREVIEWS: Record<ResultMode, ComponentType<PreviewProps>> = {
	combined: CombinedPreview,
	single: IndividualPreview,
	table: TablePreview,
	graph: GraphPreview,
	live: LivePreview,
	plan: PlanPreview,
};

const NO_RUNS: QueryRun[] = [];

export interface ResultPaneProps {
	activeTab: QueryTab;
	/** Whether a run now sends only what is selected in the script. */
	runsSelection: boolean;
	onRun: () => void;
}

/** What the tab's last run returned, in the mode the tab chose. */
export function ResultPane({ activeTab, runsSelection, onRun }: ResultPaneProps) {
	const { connection, unavailable } = useQueryWorkspace();
	const runs = useQueryResults((state) => state.runs[activeTab.id] ?? NO_RUNS);
	const isLive = useIsLive(activeTab.id);
	const [chosen, setChosen] = useState(0);
	const mode = activeTab.resultMode;
	const Preview = PREVIEWS[mode] ?? CombinedPreview;
	const change = (changes: Partial<QueryTab>) =>
		useConfigStore.getState().updateQueryTab(connection, { ...changes, id: activeTab.id });

	// biome-ignore lint/correctness/useExhaustiveDependencies: a new run shows its first query
	useLayoutEffect(() => setChosen(0), [runs]);

	const titles: Partial<Record<ResultMode, string>> = {
		combined: "Results",
		live: "Live messages",
	};
	const title = titles[mode] ?? (runs.length > 1 ? `Result #${chosen + 1}` : "Result");
	const waiting = runs.length === 0 && mode !== "live";

	return (
		<ContentPane
			title={title}
			icon={iconQuery}
			// The graph's own toolbar is its edge.
			withDivider={mode !== "graph" || waiting}
			rightSection={
				<ResultControls
					tab={activeTab}
					runs={runs}
					chosen={chosen}
					isLive={isLive}
					runsSelection={runsSelection}
					onChoose={setChosen}
					onChange={change}
					onRun={onRun}
				/>
			}
		>
			{isLive && mode !== "live" && (
				<Button
					mb="md"
					fullWidth
					leftSection={<Icon path={iconLive} />}
					onClick={() => change({ resultMode: "live" })}
				>
					Open Live mode to see what the followed queries report
				</Button>
			)}
			{waiting ? (
				<Center
					h="100%"
					mih={80}
				>
					<Stack align="center">
						<Icon
							path={iconQuery}
							c="obsidian"
							size="lg"
						/>
						<Text c="obsidian">
							{unavailable ?? "Run an rrflowQL query to see its rows here"}
						</Text>
					</Stack>
				</Center>
			) : (
				<Preview
					runs={runs}
					selected={Math.min(chosen, Math.max(runs.length - 1, 0))}
					tab={activeTab}
					isLive={isLive}
				/>
			)}
		</ContentPane>
	);
}
