import { Alert, Badge, Button, Group, Loader, Paper, SimpleGrid, Stack, Text } from "@mantine/core";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useProject } from "~/project/context";
import { busyRetry } from "~/project/queries";
import { schemaQueryKey } from "~/rrflow/client/schema-views";
import { describeRrdError } from "~/rrflow/runtime";
import { formatCount, formatTime } from "~/shared/lib/format";
import { Explained } from "~/shared/ui/Explained";
import {
	describeJob,
	FILE_STATE_TABLE,
	newestJob,
	type ReadingJob,
	readTotals,
	totalsQuery,
} from "./reading";

/** How often Home asks the engine how far its reading has come. */
const READING_REFRESH_MS = 10_000;

function Figure({ value, label }: { value: number; label: string }) {
	return (
		<Stack gap={0}>
			<Text
				fz={26}
				fw={700}
				c="bright"
				lh={1.2}
			>
				{formatCount(value)}
			</Text>
			<Text
				fz="sm"
				c="slate"
			>
				{label}
			</Text>
		</Stack>
	);
}

/**
 * How far the engine has come in reading this project's source: what its
 * newest pass is doing, and the files, symbols and chunks it holds so far.
 */
export function ReadingPanel() {
	const { client, session, sessionKey, open } = useProject();
	const signedIn = Boolean(session);
	const job = useQuery({
		queryKey: ["rrd-reading-job", sessionKey],
		enabled: signedIn,
		refetchInterval: READING_REFRESH_MS,
		...busyRetry,
		queryFn: async () => {
			const jobs: ReadingJob[] = [];
			let after: string | null = null;
			do {
				const reply = await client.attunement({ action: "list", after_job_id: after });
				if (reply.kind !== "page") throw new Error("Unexpected job list response");
				jobs.push(...reply.page.jobs);
				after = reply.page.next_after_job_id ?? null;
			} while (after);
			return newestJob(jobs);
		},
	});
	// The file table exists from the engine's first read of a file; until then
	// a query on it is refused, so the registry is asked first.
	const schema = useQuery({
		queryKey: schemaQueryKey(sessionKey),
		enabled: signedIn,
		queryFn: () => client.schema(),
		refetchInterval: (query) =>
			query.state.data?.tables.some((table) => table.name === FILE_STATE_TABLE)
				? false
				: READING_REFRESH_MS,
		...busyRetry,
	});
	const started = schema.data?.tables.some((table) => table.name === FILE_STATE_TABLE) ?? false;
	const totals = useQuery({
		// Asked again each time the pass moves on, not on a clock.
		queryKey: ["rrd-reading-totals", sessionKey, job.data?.job_id, job.data?.revision],
		enabled: signedIn && started && job.dataUpdatedAt > 0,
		placeholderData: keepPreviousData,
		...busyRetry,
		queryFn: async () => {
			const view = await client.query(totalsQuery(Date.now()));
			return { totals: readTotals(view.rows), cursor: view.known_at_cursor };
		},
	});
	if (!signedIn) return null;

	// A refresh that fails keeps the last answer on screen: the engine refuses a
	// read now and then while it works, and the next refresh asks again.
	const answered = job.dataUpdatedAt > 0;
	const line = describeJob(job.data ?? null);
	const failure = job.error ?? schema.error ?? totals.error;
	const counted = totals.data?.totals;

	return (
		<Paper
			component="section"
			aria-label="Reading this project"
			withBorder
			p="md"
		>
			<Stack gap="sm">
				<Group justify="space-between">
					<Group gap="sm">
						<Explained
							help={
								<>
									RRFlow reads the project's source files so it can answer
									questions about them. It lists the files, then reads them a
									batch at a time; this panel asks the engine how far it has come
									every {READING_REFRESH_MS / 1000} seconds. A symbol is a named
									thing in the code, such as a function. A chunk is a piece of a
									file that text search looks through.
								</>
							}
						>
							<Text
								fw={700}
								c="bright"
							>
								Reading this project
							</Text>
						</Explained>
						{answered && (
							<Badge
								color={line.color}
								variant="light"
							>
								{line.label}
							</Badge>
						)}
						{line.working && <Loader size="xs" />}
					</Group>
					<Button
						variant="light"
						size="xs"
						onClick={() => open("reasoning/runs")}
					>
						Open runs
					</Button>
				</Group>
				{failure && !answered && (
					<Alert
						color="red"
						title="The engine's reading could not be read"
					>
						{describeRrdError(failure)}
					</Alert>
				)}
				{job.isPending && <Text fz="sm">Asking the engine…</Text>}
				{answered && (
					<Text fz="sm">
						{line.headline}
						{job.data &&
							` Last change ${formatTime(Number(job.data.updated_at_unix_ms))}.`}
					</Text>
				)}
				{failure && answered && (
					<Text
						fz="sm"
						c="slate"
					>
						The last refresh failed, so this is the reading from{" "}
						{formatTime(job.dataUpdatedAt)}. It is asked for again every{" "}
						{READING_REFRESH_MS / 1000} seconds. The engine said:{" "}
						{describeRrdError(failure)}
					</Text>
				)}
				{counted ? (
					<>
						<SimpleGrid cols={{ base: 1, sm: 3 }}>
							<Figure
								value={counted.parsed}
								label={counted.parsed === 1 ? "file read" : "files read"}
							/>
							<Figure
								value={counted.symbols}
								label={counted.symbols === 1 ? "symbol found" : "symbols found"}
							/>
							<Figure
								value={counted.chunks}
								label={
									counted.chunks === 1 ? "chunk to search" : "chunks to search"
								}
							/>
						</SimpleGrid>
						{(counted.refused > 0 || counted.retry > 0) && (
							<Text
								fz="sm"
								c="slate"
							>
								{counted.refused > 0 &&
									`${formatCount(counted.refused)} ${counted.refused === 1 ? "file" : "files"} the parser refused. `}
								{counted.retry > 0 &&
									`${formatCount(counted.retry)} ${counted.retry === 1 ? "file" : "files"} to try again in a later pass.`}
							</Text>
						)}
					</>
				) : (
					schema.isSuccess &&
					!started && (
						<Text
							fz="sm"
							c="slate"
						>
							No file has been read yet.
						</Text>
					)
				)}
			</Stack>
		</Paper>
	);
}
