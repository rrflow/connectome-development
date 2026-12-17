import {
	Alert,
	Badge,
	Button,
	FileInput,
	Group,
	List,
	Paper,
	Progress,
	Select,
	SimpleGrid,
	Stack,
	Switch,
	Text,
	TextInput,
} from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { declaredProperties, relationEnds, writeFamily } from "~/rrflow/client/mutations";
import { schemaQueryKey } from "~/rrflow/client/schema-views";
import type { QueryValueType } from "~/rrflow/model";
import { describeRrdError } from "~/rrflow/runtime";
import type { RrdSessionClient } from "~/rrflow/session";
import { Explained } from "~/shared/ui/Explained";
import { RecordsChangedEvent } from "~/shared/util/platform/global-events";
import { ColumnsTable } from "./columns-table";
import {
	type CsvOptions,
	DEFAULT_CSV,
	formatOf,
	mappingProblems,
	type ParsedFile,
	parseFile,
	planImport,
	suggestTypes,
} from "./plan";
import { type ImportOutcome, runImport } from "./run";

/** Refusals listed before the rest are counted. */
const SHOWN_REFUSALS = 20;

/**
 * Imports a CSV, JSON or NDJSON file into one record or relation table. Rows
 * are written in changes of up to 256, each previewed and then committed as
 * previewed; a refused change is retried row by row so every refusal names
 * its row and the engine's reason.
 */
export function ImportView({
	client,
	sessionKey,
	initial,
}: {
	client: RrdSessionClient;
	sessionKey: string;
	/** The table to import into first, from the route's `table` search. */
	initial?: string;
}) {
	const schema = useQuery({
		queryKey: schemaQueryKey(sessionKey),
		queryFn: () => client.schema(),
		retry: false,
	});
	const targets = useMemo(
		() => (schema.data?.tables ?? []).filter((table) => writeFamily(table.model) !== null),
		[schema.data],
	);
	const recordKinds = targets
		.filter((table) => writeFamily(table.model) === "record")
		.map((t) => t.name);
	const [kind, setKind] = useState<string | null>(initial ?? null);
	const [file, setFile] = useState<{ source: File; parsed: ParsedFile } | null>(null);
	const [csv, setCsv] = useState<CsvOptions>(DEFAULT_CSV);
	const [names, setNames] = useState<Record<string, string>>({});
	const [idColumn, setIdColumn] = useState<string | null>(null);
	const [ends, setEnds] = useState({ fromKind: "", fromColumn: "", toKind: "", toColumn: "" });
	const [types, setTypes] = useState<Record<string, QueryValueType>>({});
	const [chosen, setChosen] = useState<Set<string>>(new Set());
	const [skipEmpty, setSkipEmpty] = useState(true);
	const [running, setRunning] = useState<{ done: number; total: number } | null>(null);
	const [outcome, setOutcome] = useState<ImportOutcome | null>(null);

	const table = targets.find((entry) => entry.name === kind);
	const family = table ? writeFamily(table.model) : null;

	const load = async (picked: File | null, options: CsvOptions = csv) => {
		setOutcome(null);
		if (!picked) return setFile(null);
		const parsed = parseFile(await picked.text(), formatOf(picked.name), options);
		setFile({ source: picked, parsed });
		setNames({});
		const id = parsed.columns.includes("id") ? "id" : (parsed.columns[0] ?? null);
		setIdColumn(id);
		const declared = table && family ? declaredProperties(table, family) : {};
		setTypes(suggestTypes(parsed.columns, declared, parsed.rows[0]));
		setChosen(new Set(parsed.columns.filter((column) => column !== id)));
	};

	/** A changed CSV option reads the same file again with it. */
	const changeCsv = (next: CsvOptions) => {
		setCsv(next);
		if (file) void load(file.source, next);
	};

	const properties = useMemo(
		() =>
			Object.fromEntries(
				[...chosen]
					.filter((column) => types[column])
					.map((column) => [column, types[column]]),
			),
		[chosen, types],
	);
	const problems = mappingProblems({ names, properties });

	const plan = useMemo(() => {
		if (!file || !kind || !family || !idColumn) return null;
		return planImport(file.parsed.rows, {
			kind,
			family,
			idColumn,
			from: { kind: ends.fromKind, column: ends.fromColumn },
			to: { kind: ends.toKind, column: ends.toColumn },
			properties,
			names,
			validFrom: Date.now(),
			skipEmpty,
		});
	}, [file, kind, family, idColumn, properties, names, ends, skipEmpty]);

	const run = async () => {
		if (!plan) return;
		setRunning({ done: 0, total: plan.changes.length });
		const result = await runImport(
			plan,
			{
				previewChange: (mutations) => client.previewChange(mutations),
				commitChange: (preview) => client.commitChange(preview),
				discardChange: (preview) => client.discardChange(preview.handle),
				describe: describeRrdError,
			},
			(done, total) => setRunning({ done, total }),
		);
		setRunning(null);
		setOutcome(result);
		if (result.committedChanges > 0) RecordsChangedEvent.dispatch(null);
	};

	const columnOptions = file?.parsed.columns ?? [];
	const ready =
		plan &&
		plan.changes.length > 0 &&
		problems.length === 0 &&
		!running &&
		(family !== "relation" ||
			(ends.fromKind && ends.fromColumn && ends.toKind && ends.toColumn));

	return (
		<Stack>
			<Explained
				about="importing rows"
				help="Write the rows of a CSV, JSON or NDJSON file into one table. Every change is previewed by the engine and committed as previewed; rows it refuses are listed with its reason."
			>
				<Text fw={600}>Import rows from a file</Text>
			</Explained>
			{schema.isError && <Alert color="red">{schema.error.message}</Alert>}
			<SimpleGrid cols={{ base: 1, md: 2 }}>
				<Select
					label="Table"
					searchable
					placeholder="A record or relation table"
					data={targets.map((entry) => ({
						value: entry.name,
						label: `${entry.name} - ${entry.model.replaceAll("_", " ")}`,
					}))}
					value={kind}
					onChange={(value) => {
						setKind(value);
						setFile(null);
						setOutcome(null);
						const next = targets.find((entry) => entry.name === value);
						const declaredEnds = relationEnds(next);
						setEnds({
							fromKind: declaredEnds.from[0] ?? "",
							fromColumn: "",
							toKind: declaredEnds.to[0] ?? "",
							toColumn: "",
						});
					}}
				/>
				<FileInput
					label="File"
					placeholder="Choose a .csv, .json, .ndjson or .jsonl file"
					accept=".csv,.json,.ndjson,.jsonl,text/csv,application/json"
					disabled={!kind}
					onChange={load}
				/>
			</SimpleGrid>
			{file && (
				<Paper
					withBorder
					p="md"
				>
					<Stack gap="sm">
						<Group gap="xs">
							<Badge variant="light">{file.parsed.rows.length} rows</Badge>
							<Badge variant="light">{file.parsed.columns.length} columns</Badge>
							{file.parsed.errors.length > 0 && (
								<Badge color="red">{file.parsed.errors.length} unreadable</Badge>
							)}
						</Group>
						{formatOf(file.source.name) === "csv" && (
							<SimpleGrid cols={{ base: 1, md: 3 }}>
								<Switch
									mt="xl"
									label="First line names the columns"
									checked={csv.headers}
									onChange={(event) =>
										changeCsv({ ...csv, headers: event.currentTarget.checked })
									}
								/>
								<TextInput
									label="Delimiter"
									description="Empty detects it; \t is a tab"
									placeholder="Detected"
									value={csv.delimiter}
									onChange={(event) =>
										changeCsv({ ...csv, delimiter: event.currentTarget.value })
									}
								/>
							</SimpleGrid>
						)}
						{file.parsed.errors.slice(0, 5).map((error) => (
							<Text
								key={error}
								size="sm"
								c="red"
							>
								{error}
							</Text>
						))}
						<SimpleGrid cols={{ base: 1, md: 3 }}>
							<Select
								label="Id column"
								data={columnOptions}
								value={idColumn}
								onChange={setIdColumn}
							/>
							<Switch
								mt="xl"
								label="Leave empty cells out"
								checked={skipEmpty}
								onChange={(event) => setSkipEmpty(event.currentTarget.checked)}
							/>
						</SimpleGrid>
						{family === "relation" && (
							<SimpleGrid cols={{ base: 2, md: 4 }}>
								<Select
									label="From kind"
									data={recordKinds}
									value={ends.fromKind || null}
									onChange={(v) => setEnds({ ...ends, fromKind: v ?? "" })}
								/>
								<Select
									label="From id column"
									data={columnOptions}
									value={ends.fromColumn || null}
									onChange={(v) => setEnds({ ...ends, fromColumn: v ?? "" })}
								/>
								<Select
									label="To kind"
									data={recordKinds}
									value={ends.toKind || null}
									onChange={(v) => setEnds({ ...ends, toKind: v ?? "" })}
								/>
								<Select
									label="To id column"
									data={columnOptions}
									value={ends.toColumn || null}
									onChange={(v) => setEnds({ ...ends, toColumn: v ?? "" })}
								/>
							</SimpleGrid>
						)}
						<ColumnsTable
							columns={columnOptions.filter((column) => column !== idColumn)}
							firstRow={file.parsed.rows[0]}
							chosen={chosen}
							onChosen={setChosen}
							types={types}
							onTypes={setTypes}
							names={names}
							onNames={setNames}
						/>
						{problems.map((problem) => (
							<Text
								key={problem}
								size="sm"
								c="red"
							>
								{problem}
							</Text>
						))}
					</Stack>
				</Paper>
			)}
			{plan && (
				<Paper
					withBorder
					p="md"
				>
					<Stack gap="sm">
						<Text>
							{plan.changes.reduce((sum, change) => sum + change.rows.length, 0)} rows
							ready in {plan.changes.length} changes; {plan.refused.length} refused
							before sending.
						</Text>
						{plan.refused.length > 0 && (
							<List size="sm">
								{plan.refused.slice(0, SHOWN_REFUSALS).map((refusal) => (
									<List.Item key={refusal.row}>
										Row {refusal.row}: {refusal.reason}
									</List.Item>
								))}
								{plan.refused.length > SHOWN_REFUSALS && (
									<List.Item>
										and {plan.refused.length - SHOWN_REFUSALS} more
									</List.Item>
								)}
							</List>
						)}
						{running && (
							<Progress
								value={(running.done / Math.max(1, running.total)) * 100}
								animated
							/>
						)}
						<Group>
							<Button
								disabled={!ready}
								loading={Boolean(running)}
								onClick={run}
							>
								Import into {kind}
							</Button>
						</Group>
					</Stack>
				</Paper>
			)}
			{outcome && (
				<Alert
					color={outcome.refused.length > 0 ? "yellow" : "green"}
					title={`${outcome.committedRows} rows written in ${outcome.committedChanges} changes; ${outcome.refused.length} refused by the engine`}
				>
					<Stack gap={4}>
						{outcome.lastCursor !== null && (
							<Text size="sm">Last commit at cursor {outcome.lastCursor}.</Text>
						)}
						{outcome.refused.slice(0, SHOWN_REFUSALS).map((refusal) => (
							<Text
								key={refusal.row}
								size="sm"
							>
								Row {refusal.row}: {refusal.reason}
							</Text>
						))}
						{outcome.refused.length > SHOWN_REFUSALS && (
							<Text size="sm">
								and {outcome.refused.length - SHOWN_REFUSALS} more
							</Text>
						)}
					</Stack>
				</Alert>
			)}
		</Stack>
	);
}
