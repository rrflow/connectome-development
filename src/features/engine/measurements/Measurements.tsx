import {
	Alert,
	Badge,
	Box,
	Button,
	Group,
	List,
	Progress,
	SimpleGrid,
	Stack,
	Table,
	Text,
} from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { adapter } from "~/platform/current-adapter";
import { readMetrics } from "~/rrflow/metrics";
import { formatCount, formatSize, formatTime } from "~/shared/lib/format";
import { Explained } from "~/ui/Explained";
import { showError, showInfo } from "~/ui/notices/Notify";
import { Stat } from "~/ui/Stat";
import { PrimaryTitle } from "~/ui/text/PrimaryTitle";
import {
	holderRows,
	measurementFile,
	measurementFileName,
	measurementText,
	operationRows,
	SLOW,
	spanText,
	standsOut,
	totals,
	typical,
} from "./measure";

export interface MeasurementsProps {
	/** The window's connection to this project's engine. */
	profile: string;
	sessionKey: string;
}

/** How often the measurements are read again, in milliseconds. */
const REFRESH = 5_000;

/** What the engine has measured of its own work since it started, with copy and save. */
export function Measurements({ profile, sessionKey }: MeasurementsProps) {
	const read = useQuery({
		queryKey: ["rrd-metrics", sessionKey],
		refetchInterval: REFRESH,
		retry: false,
		queryFn: () => readMetrics(profile),
	});
	const snapshot = read.data;
	const rows = snapshot ? operationRows(snapshot) : [];
	const sum = totals(rows);
	const notes = snapshot ? standsOut(snapshot) : [];
	const slot = snapshot?.writer_slot;
	const holders = snapshot ? holderRows(snapshot) : [];

	const copy = async () => {
		if (!snapshot) return;
		try {
			await navigator.clipboard.writeText(measurementText(snapshot));
			showInfo({
				title: "Measurements copied",
				subtitle: `${formatCount(rows.length)} operations`,
			});
		} catch (error) {
			showError({ title: "The measurements could not be copied", content: error });
		}
	};

	const save = async () => {
		if (!snapshot) return;
		const now = Date.now();
		const saved = await adapter.saveFile(
			"Save the measurements",
			measurementFileName(now),
			[{ name: "JSON file", extensions: ["json"] }],
			() => new Blob([measurementFile(snapshot, now)], { type: "application/json" }),
		);
		if (saved)
			showInfo({
				title: "Measurements saved",
				subtitle: `${formatCount(rows.length)} operations`,
			});
	};

	return (
		<Stack gap="lg">
			<Group
				justify="space-between"
				align="flex-start"
			>
				<Box>
					<Explained help="The engine counts every request it answers and times it, and times how long each write waits for its one writer. It keeps these numbers in memory only: they start again from zero when the engine restarts. Requests over a live connection are not counted yet.">
						<PrimaryTitle>Measurements</PrimaryTitle>
					</Explained>
					{snapshot && (
						<Text
							c="dimmed"
							size="sm"
						>
							Counted since {formatTime(snapshot.measured_since_unix_ms)}. Read{" "}
							{formatTime(snapshot.observed_at_unix_ms)}, again every {REFRESH / 1000}{" "}
							seconds.
						</Text>
					)}
				</Box>
				<Group gap="xs">
					<Button
						variant="light"
						onClick={copy}
						disabled={!snapshot}
					>
						Copy as text
					</Button>
					<Button
						onClick={save}
						disabled={!snapshot}
					>
						Save to a file
					</Button>
				</Group>
			</Group>
			{read.error && (
				<Alert
					color="red"
					title="The engine could not give its measurements"
				>
					{read.error.message}
				</Alert>
			)}
			{snapshot && slot && (
				<>
					<SimpleGrid
						cols={{ base: 2, md: 4 }}
						aria-label="The engine now"
					>
						<Stat
							label="Requests answered"
							value={formatCount(sum.answered)}
						/>
						<Stat
							label="Refused"
							value={formatCount(sum.refused)}
						/>
						<Stat
							label="Being answered now"
							value={formatCount(sum.inFlight)}
						/>
						<Stat
							label="Writes waiting now"
							value={formatCount(slot.waiting)}
						/>
						<Stat
							label="Longest wait to write"
							value={spanText(slot.wait.max_micros)}
						/>
						<Stat
							label="Writes turned away"
							value={formatCount(slot.refused)}
						/>
						<Stat
							label="Memory"
							value={formatSize(snapshot.process.resident_bytes)}
						/>
						<Stat
							label="Processor time used"
							value={
								typeof snapshot.process.cpu_time_ms === "number"
									? spanText(snapshot.process.cpu_time_ms * 1000)
									: "—"
							}
						/>
					</SimpleGrid>
					<Alert
						color={notes.length ? "orange" : "teal"}
						title={notes.length ? "What stands out" : "Nothing stands out"}
					>
						{notes.length ? (
							<List
								size="sm"
								aria-label="What stands out"
							>
								{notes.map((note) => (
									<List.Item key={note}>{note}</List.Item>
								))}
							</List>
						) : (
							"No request took a second or more, and no write waited or was turned away."
						)}
					</Alert>
					<Table
						aria-label="Where the time went"
						verticalSpacing="xs"
					>
						<Table.Caption>
							One row for each kind of request the engine has answered, the one that
							took the most time in all first. "Usually up to" is the time half of
							them finished within.
						</Table.Caption>
						<Table.Thead>
							<Table.Tr>
								<Table.Th>Request</Table.Th>
								<Table.Th>Answered</Table.Th>
								<Table.Th>Refused</Table.Th>
								<Table.Th>Usually up to</Table.Th>
								<Table.Th>Slowest</Table.Th>
								<Table.Th>Time in all</Table.Th>
								<Table.Th>Share of the time</Table.Th>
							</Table.Tr>
						</Table.Thead>
						<Table.Tbody>
							{rows.map((row) => (
								<Table.Tr key={row.operation}>
									<Table.Td>
										<Text
											span
											title={row.operation}
										>
											{row.name}
										</Text>{" "}
										{row.inFlight > 0 && (
											<Badge
												size="sm"
												variant="light"
											>
												{formatCount(row.inFlight)} now
											</Badge>
										)}
									</Table.Td>
									<Table.Td>{formatCount(row.answered)}</Table.Td>
									<Table.Td>{formatCount(row.refused)}</Table.Td>
									<Table.Td>
										{row.typicalMicros === null
											? "—"
											: spanText(row.typicalMicros)}
									</Table.Td>
									<Table.Td>
										{spanText(row.longestMicros)}{" "}
										{row.longestMicros >= SLOW && (
											<Badge
												size="sm"
												color="orange"
												variant="light"
											>
												Slow
											</Badge>
										)}
									</Table.Td>
									<Table.Td>{spanText(row.totalMicros)}</Table.Td>
									<Table.Td miw={140}>
										<Group
											gap="xs"
											wrap="nowrap"
										>
											<Progress
												value={row.share * 100}
												flex={1}
												aria-label={`${row.name}: share of the time`}
											/>
											<Text size="sm">{Math.round(row.share * 100)}%</Text>
										</Group>
									</Table.Td>
								</Table.Tr>
							))}
						</Table.Tbody>
					</Table>
					<Table
						aria-label="Writes"
						verticalSpacing="xs"
					>
						<Table.Caption>
							The engine lets one write happen at a time. Every write waits here for
							its turn.
						</Table.Caption>
						<Table.Thead>
							<Table.Tr>
								<Table.Th>Writes</Table.Th>
								<Table.Th>How many</Table.Th>
								<Table.Th>Usually waited up to</Table.Th>
								<Table.Th>Longest wait</Table.Th>
							</Table.Tr>
						</Table.Thead>
						<Table.Tbody>
							<Table.Tr>
								<Table.Td>Given their turn</Table.Td>
								<Table.Td>{formatCount(slot.admitted)}</Table.Td>
								<Table.Td>{waited(typical(slot.wait))}</Table.Td>
								<Table.Td>{spanText(slot.wait.max_micros)}</Table.Td>
							</Table.Tr>
							<Table.Tr>
								<Table.Td>Turned away before their turn</Table.Td>
								<Table.Td>{formatCount(slot.refused)}</Table.Td>
								<Table.Td>{waited(typical(slot.refused_wait))}</Table.Td>
								<Table.Td>{spanText(slot.refused_wait.max_micros)}</Table.Td>
							</Table.Tr>
						</Table.Tbody>
					</Table>
					<Table
						aria-label="What kept the writer"
						verticalSpacing="xs"
					>
						<Table.Caption>
							While one kind of work keeps the writer, no other write of this project
							can start. The work that kept it longest in all is first.
						</Table.Caption>
						<Table.Thead>
							<Table.Tr>
								<Table.Th>What kept the writer</Table.Th>
								<Table.Th>Times</Table.Th>
								<Table.Th>Usually up to</Table.Th>
								<Table.Th>Longest</Table.Th>
								<Table.Th>Time in all</Table.Th>
								<Table.Th>Share of the time kept</Table.Th>
							</Table.Tr>
						</Table.Thead>
						<Table.Tbody>
							{holders.map((holder) => (
								<Table.Tr key={holder.work}>
									<Table.Td>
										<Text
											span
											title={holder.work}
										>
											{holder.name}
										</Text>
									</Table.Td>
									<Table.Td>{formatCount(holder.times)}</Table.Td>
									<Table.Td>{waited(holder.typicalMicros)}</Table.Td>
									<Table.Td>
										{spanText(holder.longestMicros)}{" "}
										{holder.longestMicros >= SLOW && (
											<Badge
												size="sm"
												color="orange"
												variant="light"
											>
												Long
											</Badge>
										)}
									</Table.Td>
									<Table.Td>{spanText(holder.totalMicros)}</Table.Td>
									<Table.Td miw={140}>
										<Group
											gap="xs"
											wrap="nowrap"
										>
											<Progress
												value={holder.share * 100}
												flex={1}
												aria-label={`${holder.name}: share of the time the writer was kept`}
											/>
											<Text size="sm">{Math.round(holder.share * 100)}%</Text>
										</Group>
									</Table.Td>
								</Table.Tr>
							))}
						</Table.Tbody>
					</Table>
				</>
			)}
		</Stack>
	);
}

const waited = (micros: number | null) => (micros === null ? "—" : spanText(micros));
