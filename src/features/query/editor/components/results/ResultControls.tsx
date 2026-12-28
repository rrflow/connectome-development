import { Button, Group, Tooltip } from "@mantine/core";
import { useState } from "react";
import { useEditorStore } from "~/features/query/editor/state/editors";
import { describeRrdError } from "~/rrflow/runtime";
import {
	iconBroadcastOff,
	iconCursor,
	iconDownload,
	iconList,
	iconUpload,
} from "~/shared/assets/icons";
import { ActionButton } from "~/shared/ui/controls/ActionButton";
import { Icon } from "~/shared/ui/icon/Icon";
import { showError, showInfo } from "~/shared/ui/notices/notify";
import type { QueryTab } from "~/shell/config/model/queries";
import { EMPTY_RESULT_MODES, RESULT_MODES } from "~/shell/config/options";
import { useQueryWorkspace } from "../../hooks/useQueryWorkspace";
import { stopFollowing } from "../../services/execute";
import { saveCsv, saveParquet } from "../../services/export";
import { type QueryRun, useQueryResults } from "../../state/results";
import { ListMenu } from "../controls/ListMenu";
import { runDescription } from "./preview";
import classes from "./ResultPane.module.scss";

/** Writes a query's rows to a file: CSV from the rows here, Parquet by the engine. */
function Exports({ tab, run }: { tab: QueryTab; run: QueryRun | undefined }) {
	const { client } = useQueryWorkspace();
	const [writing, setWriting] = useState(false);
	const nothing = !run?.result?.rows.length;

	const csv = async () => {
		if (run && (await saveCsv(tab, run))) {
			showInfo({ title: "Export", subtitle: "The rows were saved as CSV" });
		}
	};
	const parquet = async () => {
		if (!client || !run) return;
		setWriting(true);
		try {
			const saved = await saveParquet(client, tab, run);
			if (saved) showInfo({ title: "Export", subtitle: `Saved ${saved.path}` });
		} catch (error) {
			showError({
				title: "The engine did not export these rows",
				content: describeRrdError(error),
			});
		} finally {
			setWriting(false);
		}
	};

	return (
		<>
			<Button
				size="xs"
				disabled={nothing}
				leftSection={<Icon path={iconUpload} />}
				onClick={csv}
			>
				Export as CSV
			</Button>
			<Tooltip label="The engine runs the query again and writes Parquet; at most 1,024 rows">
				<Button
					size="xs"
					disabled={nothing || !client}
					loading={writing}
					leftSection={<Icon path={iconDownload} />}
					onClick={parquet}
				>
					Parquet
				</Button>
			</Tooltip>
		</>
	);
}

/** Runs the script, or what is selected of it: in words where there is room. */
function Run({ tab, selection, onRun }: { tab: string; selection: boolean; onRun: () => void }) {
	const running = useQueryResults((state) => state.running[tab] ?? false);
	// One the editor would underline still runs, and the engine says what is wrong.
	const valid = useEditorStore((state) => state.isQueryValid);
	const look = { variant: valid ? "gradient" : "light", loading: running, onClick: onRun };
	const label = `Run ${selection ? "selection" : "query"}`;
	return (
		<>
			<Button
				{...look}
				size="xs"
				className={classes.wide}
				rightSection={<Icon path={iconCursor} />}
			>
				{label}
			</Button>
			<ActionButton
				{...look}
				label={label}
				className={classes.slim}
			>
				<Icon path={iconCursor} />
			</ActionButton>
		</>
	);
}

export interface ResultControlsProps {
	tab: QueryTab;
	runs: QueryRun[];
	/** Which query of the script the single-result modes show, from zero. */
	chosen: number;
	isLive: boolean;
	runsSelection: boolean;
	onChoose: (index: number) => void;
	onChange: (changes: Partial<QueryTab>) => void;
	onRun: () => void;
}

/** What is shown of the results and how, and the button that runs the script. */
export function ResultControls(props: ResultControlsProps) {
	const { tab, runs, chosen, isLive, onChoose, onChange } = props;
	const { client } = useQueryWorkspace();
	const mode = tab.resultMode;
	const single = mode !== "combined" && mode !== "live";

	return (
		<Group
			className={classes.controls}
			wrap="nowrap"
		>
			{mode === "table" && (
				<Exports
					tab={tab}
					run={runs[chosen]}
				/>
			)}
			{mode === "live" && isLive && (
				<Button
					size="xs"
					color="red"
					leftSection={<Icon path={iconBroadcastOff} />}
					onClick={() => stopFollowing(client, tab.id)}
				>
					Stop listening
				</Button>
			)}
			{mode === "combined" && (
				<ListMenu
					label="Change how queries with no rows show"
					icon={
						EMPTY_RESULT_MODES.find(({ value }) => value === tab.emptyResultMode)?.icon
					}
					data={EMPTY_RESULT_MODES}
					value={tab.emptyResultMode}
					onChange={(emptyResultMode) => onChange({ emptyResultMode })}
				>
					{`${runs.length} ${runs.length === 1 ? "result" : "results"}`}
				</ListMenu>
			)}
			{single && runs.length > 1 && (
				<ListMenu
					label="Change result"
					icon={iconList}
					data={runs.map((run, index) => ({
						label: `Query ${index + 1}`,
						description: runDescription(run),
						value: String(index),
					}))}
					value={String(chosen)}
					onChange={(index) => onChoose(Number(index))}
				>
					{`Query ${chosen + 1}`}
				</ListMenu>
			)}
			<ListMenu
				label="Change result mode"
				icon={RESULT_MODES.find(({ value }) => value === mode)?.icon}
				data={RESULT_MODES}
				value={mode}
				onChange={(resultMode) => onChange({ resultMode })}
			>
				{RESULT_MODES.find(({ value }) => value === mode)?.label}
			</ListMenu>
			<Run
				tab={tab.id}
				selection={props.runsSelection}
				onRun={props.onRun}
			/>
		</Group>
	);
}
