import { Alert, Button, Code, Paper, Select, Stack, Text } from "@mantine/core";
import { type SourceCandidate } from "~/rrflow/tasks";
import type { TaskDetail } from "./detail/useTaskDetail";

/** The endpoint the engine proposed for a task, and the source a worker may be given. */
export function TaskProposalPanel({ detail }: { detail: TaskDetail }) {
	const {
		proposal,
		busy,
		proposing,
		reading,
		needsReadback,
		hasAssessmentRecovery,
		readSources,
		sourceError,
		sourceInventory,
		selectedSourceIdentity,
		workerDraftCache,
		setSelectedSourceIdentity,
		setSourceExportApproved,
		setWorkerReview,
		setWorker,
		selectedSource,
		reviewWorker,
	} = detail;
	if (!proposal) return null;
	return (
		<Paper
			withBorder
			p="sm"
		>
			<Stack gap="xs">
				<Text fw={650}>
					{proposal.choice.kind === "select"
						? `Proposed binding: ${proposal.choice.binding_id}`
						: `Controller abstained: ${proposal.choice.reason}`}
				</Text>
				{proposal.choice.kind === "select" && (
					<Text>Effort: {proposal.choice.effort ?? "Provider default"}</Text>
				)}
				<Text>
					Observed service alias: {proposal.service_id} · Elapsed:{" "}
					{proposal.elapsed_ms ?? "unknown"} ms
				</Text>
				<Code
					block
				>{`Attempt: ${proposal.attempt_id}\nTask: ${proposal.task_sha256}\nConfiguration: ${proposal.configuration_sha256}\nResponse: ${proposal.response_sha256}`}</Code>
				<Text size="sm">
					This receipt records a proposal. It does not prove worker execution, model
					quality or reviewed training consent.
				</Text>
				{proposal.choice.kind === "select" && (
					<Stack gap="xs">
						<Button
							variant="light"
							disabled={
								busy ||
								proposing ||
								reading ||
								needsReadback ||
								hasAssessmentRecovery
							}
							onClick={() => void readSources()}
						>
							Read project source inventory
						</Button>
						{sourceError && (
							<Alert
								color="orange"
								title="Project source unavailable"
							>
								{sourceError}. No source was selected. Older inventory schemas may
								not publish this typed field.
							</Alert>
						)}
						{sourceInventory && (
							<>
								<Text size="sm">
									Stored inventory observation at read cursor{" "}
									{sourceInventory.read_cursor}. it does not authenticate the
									current accepted head, current file, or export permission.
								</Text>
								<Code
									block
								>{`Read manifest: ${sourceInventory.read_manifest_sha256}\nIdentity version: ${sourceInventory.result_identity_version}`}</Code>
								<Select
									label="Optional project file"
									placeholder="No project source"
									data={[
										{ value: "", label: "No project source" },
										...sourceInventory.entries.map(
											(entry: SourceCandidate) => ({
												value: entry.entry_identity,
												label: `${entry.path} · ${entry.bytes} bytes`,
											}),
										),
									]}
									value={selectedSourceIdentity ?? ""}
									allowDeselect={false}
									searchable
									disabled={busy || proposing || reading}
									onChange={(value) => {
										workerDraftCache.current.clear();
										setSelectedSourceIdentity(value || null);
										setSourceExportApproved(false);
										setWorkerReview(null);
										setWorker(null);
									}}
								/>
								{(sourceInventory.truncated ||
									sourceInventory.incomplete_rows > 0 ||
									sourceInventory.unavailable_rows > 0 ||
									sourceInventory.oversized_rows > 0) && (
									<Alert
										color="orange"
										title="Inventory view is incomplete"
									>
										{sourceInventory.truncated &&
											"The query was truncated or reached its row cap; more entries may exist. "}
										{sourceInventory.incomplete_rows > 0 &&
											`${sourceInventory.incomplete_rows} malformed rows were omitted. `}
										{sourceInventory.unavailable_rows > 0 &&
											`${sourceInventory.unavailable_rows} rows lacked typed source metadata and were left unselectable; they may be older-schema, redacted, or non-file records. `}
										{sourceInventory.oversized_rows > 0 &&
											`${sourceInventory.oversized_rows} files exceed the route request cap and were omitted. `}
										A shown file remains subject to the engine's current
										dispatch checks.
									</Alert>
								)}
							</>
						)}
						{selectedSource && (
							<Code
								block
							>{`Selected path: ${selectedSource.path}\nEntry identity: ${selectedSource.entry_identity}\nContent SHA-256: ${selectedSource.content_sha256}\nObserved bytes: ${selectedSource.bytes}`}</Code>
						)}
						<Button
							disabled={
								busy ||
								proposing ||
								reading ||
								needsReadback ||
								hasAssessmentRecovery
							}
							onClick={() => void reviewWorker()}
						>
							Review worker and selected source
						</Button>
					</Stack>
				)}
			</Stack>
		</Paper>
	);
}
