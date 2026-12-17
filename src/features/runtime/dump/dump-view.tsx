import {
	Alert,
	Badge,
	Button,
	Checkbox,
	FileInput,
	Group,
	List,
	Paper,
	Progress,
	Stack,
	Table,
	Text,
} from "@mantine/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import dayjs from "dayjs";
import { useState } from "react";
import { adapter } from "~/adapter";
import { schemaQueryKey } from "~/rrflow/client/schema-views";
import { describeRrdError } from "~/rrflow/runtime";
import type { RrdSessionClient } from "~/rrflow/session";
import { formatCount } from "~/shared/lib/format";
import { Explained } from "~/shared/ui/Explained";
import { RecordsChangedEvent } from "~/shared/util/platform/global-events";
import { showErrorNotification, showInfo } from "~/shared/util/text/helpers";
import { databaseQueryKey } from "../types";
import { dumpTables, type ReadDump, readDump, unchosenEnds } from "./database-dump";
import { exportDatabase, type RestoreOutcome, restoreDatabase } from "./run-dump";
import { TablePicker } from "./table-picker";

/** Refusals listed per table before the rest are counted. */
const SHOWN_REFUSALS = 5;

/**
 * The whole database as one file: Save writes the schema as one rrflowQL
 * program and every current row of every record and relation table; Restore
 * runs that program and writes the rows again, each change previewed and
 * committed as previewed. History is not carried: restored rows hold from the
 * time the restore runs.
 */
export function DumpView({ client, sessionKey }: { client: RrdSessionClient; sessionKey: string }) {
	const queries = useQueryClient();
	const schema = useQuery({
		queryKey: schemaQueryKey(sessionKey),
		queryFn: () => client.schema(),
		retry: false,
	});
	const [saving, setSaving] = useState<string | null>(null);
	const [dump, setDump] = useState<{ name: string; read: ReadDump } | null>(null);
	const [replaceSchema, setReplaceSchema] = useState(false);
	const [running, setRunning] = useState<string | null>(null);
	const [outcome, setOutcome] = useState<RestoreOutcome | null>(null);

	const planned = schema.data ? dumpTables(schema.data.tables) : null;
	const savable = planned?.tables.map((table) => table.name) ?? [];
	/** The tables to save; null while every table is. */
	const [picked, setPicked] = useState<Set<string> | null>(null);
	const chosen = picked ?? new Set(savable);
	const every = savable.every((name) => chosen.has(name));
	const orphans = schema.data ? unchosenEnds(schema.data.tables, chosen) : [];

	const save = async () => {
		if (!schema.data) return;
		setSaving("Counting rows…");
		try {
			const now = Date.now();
			const file = await exportDatabase(
				client,
				schema.data,
				now,
				(table, read) => setSaving(`${table}: ${formatCount(read)} rows read`),
				every ? null : chosen,
			);
			const rows = file.header.tables.reduce((sum, table) => sum + table.rows, 0);
			const saved = await adapter.saveFile(
				"Save database",
				`rrflow-${dayjs(now).format("YYYY-MM-DD")}.rrflow.ndjson`,
				[{ name: "RRFlow database dump", extensions: ["ndjson"] }],
				() => new Blob([file.text], { type: "text/plain" }),
			);
			if (saved) {
				showInfo({
					title: "Database saved",
					subtitle:
						file.short.length === 0
							? `${file.header.tables.length} tables, ${formatCount(rows)} rows`
							: `${formatCount(rows)} rows; ${file.short.map((s) => s.table).join(", ")} changed while reading`,
				});
			}
		} catch (failure) {
			showErrorNotification({
				title: "Saving the database failed",
				content: describeRrdError(failure),
			});
		} finally {
			setSaving(null);
		}
	};

	const load = async (picked: File | null) => {
		setOutcome(null);
		setDump(picked ? { name: picked.name, read: readDump(await picked.text()) } : null);
	};

	const existing = new Set(schema.data?.tables.map((table) => table.name) ?? []);
	const header = dump?.read.header ?? null;
	const replaced =
		header?.tables.filter((table) => table.statement && existing.has(table.name)) ?? [];
	const missing =
		header?.tables.filter((table) => !table.statement && !existing.has(table.name)) ?? [];
	const ready = header && !running && (replaced.length === 0 || replaceSchema);

	const restore = async () => {
		if (!dump || !header) return;
		setRunning("Running the schema program…");
		try {
			const result = await restoreDatabase(
				{
					query: (text) => client.query(text),
					queryProgram: (program) => client.queryProgram(program),
					previewChange: (mutations) => client.previewChange(mutations),
					commitChange: (preview) => client.commitChange(preview),
					discardChange: (preview) => client.discardChange(preview.handle),
					describe: describeRrdError,
				},
				dump.read,
				Date.now(),
				(table, done, total) => setRunning(`${table}: change ${done} of ${total}`),
			);
			setOutcome(result);
			await queries.invalidateQueries({ queryKey: schemaQueryKey(sessionKey) });
			await queries.invalidateQueries({ queryKey: databaseQueryKey(sessionKey) });
			if (result.tables.some((table) => table.outcome.committedChanges > 0)) {
				RecordsChangedEvent.dispatch(null);
			}
		} catch (failure) {
			showErrorNotification({ title: "Restore failed", content: describeRrdError(failure) });
		} finally {
			setRunning(null);
		}
	};

	return (
		<Stack>
			{schema.isError && <Alert color="red">{schema.error.message}</Alert>}

			<Paper
				withBorder
				p="md"
			>
				<Stack gap="sm">
					<Explained
						about="saving and restoring"
						help="Save the whole database to one file, or restore one. The file holds the schema as one rrflowQL program of TABLE statements and every current row of every record and relation table, with each value as the engine typed it. It holds current rows, not their history: restored rows hold from the time the restore runs."
					>
						<Text fw={600}>Save this database</Text>
					</Explained>
					{planned && (
						<Group gap="xs">
							<Badge variant="light">{planned.tables.length} tables</Badge>
							<Badge variant="light">
								{planned.tables.filter((table) => table.statement).length} with a
								TABLE statement
							</Badge>
							{planned.skipped.length > 0 && (
								<Badge color="gray">{planned.skipped.length} left out</Badge>
							)}
						</Group>
					)}
					{planned && planned.skipped.length > 0 && (
						<List size="sm">
							{planned.skipped.map((skip) => (
								<List.Item key={skip.name}>
									{skip.name}: {skip.reason}
								</List.Item>
							))}
						</List>
					)}
					{savable.length > 0 && (
						<TablePicker
							tables={savable}
							chosen={chosen}
							onChange={setPicked}
						/>
					)}
					{orphans.map(({ table, ends }) => (
						<Text
							key={table}
							size="sm"
							c="orange"
						>
							{table} relates {ends.join(" and ")}, which this save leaves out; its
							rows restore only into a database that has them.
						</Text>
					))}
					<Group>
						<Button
							onClick={save}
							loading={saving !== null}
							disabled={!schema.data || chosen.size === 0}
						>
							{every
								? "Save database"
								: `Save ${chosen.size} ${chosen.size === 1 ? "table" : "tables"}`}
						</Button>
						{saving && <Text size="sm">{saving}</Text>}
					</Group>
				</Stack>
			</Paper>

			<Paper
				withBorder
				p="md"
			>
				<Stack gap="sm">
					<Text fw={600}>Restore a database file</Text>
					<FileInput
						label="Dump"
						placeholder="Choose a .rrflow.ndjson file"
						accept=".ndjson,.jsonl"
						onChange={load}
					/>
					{dump?.read.errors.slice(0, 5).map((error) => (
						<Text
							key={error}
							size="sm"
							c="red"
						>
							{error}
						</Text>
					))}
					{header && (
						<Table withTableBorder>
							<Table.Thead>
								<Table.Tr>
									<Table.Th>Table</Table.Th>
									<Table.Th>Model</Table.Th>
									<Table.Th>Rows</Table.Th>
									<Table.Th>Schema</Table.Th>
								</Table.Tr>
							</Table.Thead>
							<Table.Tbody>
								{header.tables.map((table) => (
									<Table.Tr key={table.name}>
										<Table.Td>{table.name}</Table.Td>
										<Table.Td>{table.model.replaceAll("_", " ")}</Table.Td>
										<Table.Td>
											{formatCount(
												dump?.read.rows.get(table.name)?.length ?? 0,
											)}
										</Table.Td>
										<Table.Td>
											{table.statement
												? existing.has(table.name)
													? "replaces this database's definition"
													: "creates it"
												: (table.note ?? "none")}
										</Table.Td>
									</Table.Tr>
								))}
							</Table.Tbody>
						</Table>
					)}
					{replaced.length > 0 && (
						<Checkbox
							label={`Replace the definitions of ${replaced.map((t) => t.name).join(", ")}, which this database already has`}
							checked={replaceSchema}
							onChange={(event) => setReplaceSchema(event.currentTarget.checked)}
						/>
					)}
					{missing.length > 0 && (
						<Alert color="orange">
							{missing.map((t) => t.name).join(", ")} has no TABLE statement and is
							not in this database, so the engine will refuse its rows.
						</Alert>
					)}
					<Group>
						<Button
							onClick={restore}
							disabled={!ready}
							loading={running !== null}
						>
							Restore
						</Button>
						{running && <Text size="sm">{running}</Text>}
					</Group>
					{running && (
						<Progress
							value={100}
							animated
						/>
					)}
					{outcome && <RestoreSummary outcome={outcome} />}
				</Stack>
			</Paper>
		</Stack>
	);
}

function RestoreSummary({ outcome }: { outcome: RestoreOutcome }) {
	return (
		<Stack gap="xs">
			{outcome.schema && "refused" in outcome.schema && (
				<Alert color="red">
					The schema program was refused, so no rows were written:{" "}
					{outcome.schema.refused}
				</Alert>
			)}
			{outcome.schema && "state" in outcome.schema && (
				<Text size="sm">Schema program: {outcome.schema.state}</Text>
			)}
			{outcome.tables.map(({ table, rows, outcome: result }) => (
				<Stack
					key={table}
					gap={2}
				>
					<Text size="sm">
						{table}: {formatCount(result.committedRows)} of {formatCount(rows)} rows
						written
						{result.refused.length > 0
							? `, ${formatCount(result.refused.length)} refused`
							: ""}
					</Text>
					{result.refused.slice(0, SHOWN_REFUSALS).map((refusal) => (
						<Text
							key={refusal.row}
							size="xs"
							c="red"
						>
							Row {refusal.row}: {refusal.reason}
						</Text>
					))}
				</Stack>
			))}
		</Stack>
	);
}
