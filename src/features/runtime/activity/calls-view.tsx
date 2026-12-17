import {
	Badge,
	Box,
	Button,
	Group,
	MultiSelect,
	Paper,
	ScrollArea,
	Stack,
	Switch,
	Table,
	Text,
} from "@mantine/core";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { adapter } from "~/platform";
import {
	type CallRecord,
	callLog,
	callLogFile,
	summarizeCalls,
} from "~/rrflow/connection/call-log";
import { formatCount, formatTime } from "~/shared/lib/format";
import { Explained } from "~/shared/ui/Explained";
import { showInfo } from "~/shared/ui/notices/notify";
import { PrimaryTitle } from "~/shared/ui/text/PrimaryTitle";
import { useConfigStore } from "~/shell/stores/config";

const entries = () => callLog.entries();
const subscribe = (listener: () => void) => callLog.subscribe(listener);

const words = (command: string) => command.replace(/^rrd_/, "").replaceAll("_", " ");
const milliseconds = (ms: number) => `${ms < 10 ? ms.toFixed(1) : Math.round(ms)} ms`;

/**
 * Applies the two connection settings (record calls, how many to keep) to the
 * window's call log; every view of an open project runs it.
 */
export function useCallLogSettings() {
	const enabled = useConfigStore((state) => state.settings.behavior.recordDiagnostics);
	const size = useConfigStore((state) => state.settings.behavior.diagnosticsHistorySize);
	useEffect(() => callLog.configure(enabled, size), [enabled, size]);
}

/** The calls this window made to the engine, with their timing and outcome. */
export function CallsView() {
	const calls = useSyncExternalStore(subscribe, entries);
	const enabled = useConfigStore((state) => state.settings.behavior.recordDiagnostics);
	const size = useConfigStore((state) => state.settings.behavior.diagnosticsHistorySize);
	const updateSettings = useConfigStore((state) => state.updateSettings);
	const [chosen, setChosen] = useState<string[]>([]);
	const [open, setOpen] = useState<number | null>(null);

	const summary = useMemo(() => summarizeCalls(calls), [calls]);
	const shown = chosen.length ? calls.filter((call) => chosen.includes(call.command)) : calls;

	const save = async () => {
		const now = Date.now();
		const saved = await adapter.saveFile(
			"Save the call log",
			"connection-diagnostics.json",
			[{ name: "JSON file", extensions: ["json"] }],
			() => new Blob([callLogFile(calls, now)], { type: "application/json" }),
		);
		if (saved)
			showInfo({ title: "Call log saved", subtitle: `${formatCount(calls.length)} calls` });
	};

	return (
		<Stack gap="lg">
			<Box>
				<Explained
					help={
						<>
							Every request this window sends to the engine, with how long the engine
							took to answer and whether it failed. Only the request's name is kept,
							never what was sent, and the log stays in this window. It keeps the last{" "}
							{formatCount(size)} calls; Preferences, under Connection, changes that
							number.
						</>
					}
				>
					<PrimaryTitle>Calls from this window</PrimaryTitle>
				</Explained>
			</Box>
			<Group justify="space-between">
				<Switch
					checked={enabled}
					onChange={(event) =>
						updateSettings("behavior", {
							recordDiagnostics: event.currentTarget.checked,
						})
					}
					label={enabled ? "Recording calls" : "Record calls"}
				/>
				<Group gap="xs">
					<Button
						variant="light"
						onClick={() => callLog.clear()}
						disabled={calls.length === 0}
					>
						Clear
					</Button>
					<Button
						onClick={save}
						disabled={calls.length === 0}
					>
						Save as JSON
					</Button>
				</Group>
			</Group>
			{summary.length > 0 && (
				<Paper p="md">
					<Table>
						<Table.Thead>
							<Table.Tr>
								<Table.Th>Request</Table.Th>
								<Table.Th>Calls</Table.Th>
								<Table.Th>Failed</Table.Th>
								<Table.Th>Median</Table.Th>
								<Table.Th>Slowest</Table.Th>
							</Table.Tr>
						</Table.Thead>
						<Table.Tbody>
							{summary.map((row) => (
								<Table.Tr key={row.command}>
									<Table.Td ff="monospace">{words(row.command)}</Table.Td>
									<Table.Td>{formatCount(row.calls)}</Table.Td>
									<Table.Td c={row.failed ? "red" : undefined}>
										{formatCount(row.failed)}
									</Table.Td>
									<Table.Td>{milliseconds(row.medianMs)}</Table.Td>
									<Table.Td>{milliseconds(row.slowestMs)}</Table.Td>
								</Table.Tr>
							))}
						</Table.Tbody>
					</Table>
				</Paper>
			)}
			<MultiSelect
				label="Show only"
				placeholder="Every request"
				data={summary.map((row) => ({
					value: row.command,
					label: `${words(row.command)} (${formatCount(row.calls)})`,
				}))}
				value={chosen}
				onChange={setChosen}
				clearable
			/>
			{shown.length === 0 ? (
				<Text c="dimmed">
					{enabled
						? "No calls yet. Use the project and they appear here."
						: "Recording is off. Turn it on to see the calls this window makes."}
				</Text>
			) : (
				<ScrollArea.Autosize mah="60vh">
					<Table highlightOnHover>
						<Table.Thead>
							<Table.Tr>
								<Table.Th>Started</Table.Th>
								<Table.Th>Request</Table.Th>
								<Table.Th>Outcome</Table.Th>
								<Table.Th>Took</Table.Th>
							</Table.Tr>
						</Table.Thead>
						<Table.Tbody>
							{shown.map((call) => (
								<CallRow
									key={call.id}
									call={call}
									open={open === call.id}
									onToggle={() => setOpen(open === call.id ? null : call.id)}
								/>
							))}
						</Table.Tbody>
					</Table>
				</ScrollArea.Autosize>
			)}
		</Stack>
	);
}

function CallRow({
	call,
	open,
	onToggle,
}: {
	call: CallRecord;
	open: boolean;
	onToggle: () => void;
}) {
	const failed = call.outcome === "failed";
	return (
		<>
			<Table.Tr
				onClick={failed ? onToggle : undefined}
				style={{ cursor: failed ? "pointer" : undefined }}
			>
				<Table.Td>{formatTime(call.startedAt)}</Table.Td>
				<Table.Td ff="monospace">{words(call.command)}</Table.Td>
				<Table.Td>
					<Badge
						variant="light"
						color={failed ? (call.retryable ? "yellow" : "red") : "green"}
					>
						{failed ? (call.retryable ? "Failed, may retry" : "Failed") : "Answered"}
					</Badge>
				</Table.Td>
				<Table.Td>{milliseconds(call.durationMs)}</Table.Td>
			</Table.Tr>
			{open && call.message && (
				<Table.Tr>
					<Table.Td colSpan={4}>
						<Text
							fz="sm"
							ff="monospace"
							style={{ overflowWrap: "anywhere" }}
						>
							{call.message}
						</Text>
					</Table.Td>
				</Table.Tr>
			)}
		</>
	);
}
