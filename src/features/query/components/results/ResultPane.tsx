import type { SelectionRange } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { Button, Center, Group, Stack, Text, Tooltip, UnstyledButton } from "@mantine/core";
import { useLayoutEffect, useMemo, useState } from "react";
import { isMini } from "~/adapter";
import { ActionButton } from "~/components/ActionButton";
import { Icon } from "~/components/Icon";
import { ContentPane } from "~/components/Pane";
import { useSetting } from "~/hooks/app/config";
import { useStable } from "~/hooks/state/stable";
import { describeRrdError } from "~/rrflow/runtime";
import {
	iconBroadcastOff,
	iconCursor,
	iconDownload,
	iconHelp,
	iconList,
	iconLive,
	iconQuery,
	iconUpload,
} from "~/shared/assets/icons";
import { EMPTY_RESULT_MODES, RESULT_MODES } from "~/shared/config/constants";
import type { EmptyResultMode, Listable, QueryTab, ResultMode } from "~/shared/types";
import { showErrorNotification, showInfo } from "~/shared/util/text/helpers";
import { useConfigStore } from "~/shell/stores/config";
import { useQueryStore } from "~/stores/query";
import { useQueryWorkspace } from "../../hooks/useQueryWorkspace";
import { executeTab, stopFollowing } from "../../services/execute";
import { saveCsv, saveParquet } from "../../services/export";
import { useIsLive, useQueryResults } from "../../state/results";
import { ListMenu } from "../controls/ListMenu";
import { PlanPreview } from "../plan/PlanPreview";
import { CombinedPreview } from "./CombinedPreview";
import { GraphPreview } from "./GraphPreview";
import { IndividualPreview } from "./IndividualPreview";
import { LivePreview } from "./LivePreview";
import { type PreviewProps, runDescription } from "./preview";
import classes from "./ResultPane.module.scss";
import { TablePreview } from "./TablePreview";

const PREVIEW_MODES: Record<ResultMode, React.FC<PreviewProps>> = {
	combined: CombinedPreview,
	single: IndividualPreview,
	table: TablePreview,
	graph: GraphPreview,
	live: LivePreview,
	plan: PlanPreview,
};

const NO_RUNS: never[] = [];

export interface ResultPaneProps {
	activeTab: QueryTab;
	selection: SelectionRange | undefined;
	editor: EditorView;
	corners?: string;
}

/** What the tab's last run returned, in the mode the tab chose. */
export function ResultPane({ activeTab, selection, editor, corners }: ResultPaneProps) {
	const workspace = useQueryWorkspace();
	const { client, connection, unavailable } = workspace;
	const { updateQueryTab } = useConfigStore.getState();
	const runs = useQueryResults((state) => state.runs[activeTab.id] ?? NO_RUNS);
	const isRunning = useQueryResults((state) => state.running[activeTab.id] ?? false);
	const isLive = useIsLive(activeTab.id);
	const isQueryValid = useQueryStore((state) => state.isQueryValid);
	const [allowSelectionExecution] = useSetting("behavior", "querySelectionExecution");
	const [resultTab, setResultTab] = useState(1);
	const [exporting, setExporting] = useState(false);

	const selected = resultTab - 1;
	const resultMode = activeTab.resultMode;
	const showCombined = resultMode === "combined" || resultMode === "live";
	const showQueries = !showCombined && runs.length > 1;
	const selectedRun = runs[selected];

	const queryList = useMemo(
		() =>
			runs.map<Listable>((run, index) => ({
				label: `Query ${index + 1}`,
				description: runDescription(run),
				value: (index + 1).toString(),
			})),
		[runs],
	);

	// biome-ignore lint/correctness/useExhaustiveDependencies: a new run shows its first query
	useLayoutEffect(() => setResultTab(1), [runs]);

	const runQuery = useStable(() =>
		executeTab(workspace, activeTab, editor, allowSelectionExecution),
	);
	const stopListening = useStable(() => stopFollowing(client, activeTab.id));
	const setResultMode = (mode: ResultMode) =>
		updateQueryTab(connection, { id: activeTab.id, resultMode: mode });
	const setEmptyMode = (mode: EmptyResultMode) =>
		updateQueryTab(connection, { id: activeTab.id, emptyResultMode: mode });

	const exportCsv = useStable(async () => {
		if (selectedRun && (await saveCsv(activeTab, selectedRun))) {
			showInfo({ title: "Export", subtitle: "The rows were saved as CSV" });
		}
	});
	const exportParquet = useStable(async () => {
		if (!client || !selectedRun) return;
		setExporting(true);
		try {
			const saved = await saveParquet(client, activeTab, selectedRun);
			if (saved) showInfo({ title: "Export", subtitle: `Saved ${saved.path}` });
		} catch (error) {
			showErrorNotification({
				title: "The engine did not export these rows",
				content: describeRrdError(error),
			});
		} finally {
			setExporting(false);
		}
	});

	const activeMode = RESULT_MODES.find((mode) => mode.value === resultMode);
	const activeEmpty = EMPTY_RESULT_MODES.find((mode) => mode.value === activeTab.emptyResultMode);
	const panelTitle =
		resultMode === "combined"
			? "Results"
			: resultMode === "live"
				? "Live messages"
				: showQueries
					? `Result #${resultTab}`
					: "Result";
	const Preview = PREVIEW_MODES[resultMode] ?? CombinedPreview;
	const canExport = Boolean(selectedRun?.result && selectedRun.result.rows.length > 0);
	const runText = `Run ${selection && allowSelectionExecution ? "selection" : "query"}`;

	return (
		<ContentPane
			title={panelTitle}
			icon={iconQuery}
			radius={corners}
			withDivider={resultMode !== "graph" || runs.length === 0}
			rightSection={
				<Group
					align="center"
					wrap="nowrap"
					className={classes.controls}
				>
					{resultMode === "table" && (
						<>
							<Button
								onClick={exportCsv}
								variant="light"
								size="xs"
								radius="sm"
								color="obsidian"
								leftSection={<Icon path={iconUpload} />}
								disabled={!canExport}
							>
								Export as CSV
							</Button>
							<Tooltip label="The engine runs the query again and writes Parquet; at most 1,024 rows">
								<Button
									onClick={exportParquet}
									variant="light"
									size="xs"
									radius="sm"
									color="obsidian"
									leftSection={<Icon path={iconDownload} />}
									disabled={!canExport || !client}
									loading={exporting}
								>
									Parquet
								</Button>
							</Tooltip>
						</>
					)}

					{resultMode === "live" ? (
						isLive && (
							<Button
								onClick={stopListening}
								color="pink"
								variant="light"
								size="xs"
								radius="sm"
								leftSection={<Icon path={iconBroadcastOff} />}
							>
								Stop listening
							</Button>
						)
					) : resultMode === "combined" ? (
						<ListMenu
							data={EMPTY_RESULT_MODES}
							value={activeTab.emptyResultMode}
							onChange={setEmptyMode}
						>
							<Tooltip
								label="Change how queries with no rows show"
								openDelay={300}
							>
								<Button
									size="xs"
									aria-label="Change how queries with no rows show"
									variant="light"
									color="obsidian"
									leftSection={
										activeEmpty?.icon && <Icon path={activeEmpty.icon} />
									}
								>
									{runs.length} {runs.length === 1 ? "result" : "results"}
								</Button>
							</Tooltip>
						</ListMenu>
					) : (
						showQueries && (
							<ListMenu
								data={queryList}
								value={resultTab.toString()}
								onChange={(value) =>
									setResultTab(Number.parseInt(value ?? "1", 10))
								}
							>
								<Tooltip
									label="Change result"
									openDelay={300}
								>
									<Button
										size="xs"
										aria-label="Change result"
										variant="light"
										color="obsidian"
										leftSection={<Icon path={iconList} />}
									>
										Query {resultTab}
									</Button>
								</Tooltip>
							</ListMenu>
						)
					)}

					<ListMenu
						data={RESULT_MODES}
						value={resultMode}
						onChange={setResultMode}
					>
						<Tooltip
							label="Change result mode"
							openDelay={300}
						>
							{isMini ? (
								<ActionButton
									label="Change result mode"
									variant="light"
									h={30}
									w={30}
								>
									<Icon path={activeMode?.icon ?? iconHelp} />
								</ActionButton>
							) : (
								<Button
									size="xs"
									aria-label="Change result mode"
									variant="light"
									color="obsidian"
									leftSection={
										activeMode && <Icon path={activeMode.icon ?? iconHelp} />
									}
								>
									{activeMode?.label ?? "Unknown"}
								</Button>
							)}
						</Tooltip>
					</ListMenu>

					<Button
						size="xs"
						color="obsidian"
						variant={isQueryValid ? "gradient" : "light"}
						style={{ border: "none" }}
						className={classes.runLarge}
						loading={isRunning}
						onClick={runQuery}
						rightSection={<Icon path={iconCursor} />}
					>
						{runText}
					</Button>

					<ActionButton
						label={runText}
						color="obsidian"
						variant={isQueryValid ? "gradient" : "light"}
						className={classes.runSmall}
						loading={isRunning}
						onClick={runQuery}
					>
						<Icon path={iconCursor} />
					</ActionButton>
				</Group>
			}
		>
			{isLive && resultMode !== "live" && (
				<UnstyledButton
					bg="var(--mantine-color-body)"
					mb="md"
					p="md"
					onClick={() => setResultMode("live")}
					style={{ borderRadius: "var(--mantine-radius-lg)" }}
				>
					<Group>
						<Icon
							path={iconLive}
							c="obsidian"
							size="xl"
						/>
						<Text
							fw={500}
							c="bright"
						>
							Click here to open Live mode and see what the followed queries report
						</Text>
					</Group>
				</UnstyledButton>
			)}

			{runs.length === 0 && resultMode !== "live" ? (
				<Center
					h="100%"
					mih={80}
					c="obsidian"
				>
					<Stack>
						<Icon
							path={iconQuery}
							mx="auto"
							size="lg"
						/>
						{unavailable ?? "Run an rrflowQL query to see its rows here"}
					</Stack>
				</Center>
			) : (
				<Preview
					runs={runs}
					selected={Math.min(selected, Math.max(runs.length - 1, 0))}
					tab={activeTab}
					isLive={isLive}
				/>
			)}
		</ContentPane>
	);
}
