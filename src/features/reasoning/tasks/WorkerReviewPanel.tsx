import { Button, Checkbox, Code, Paper, Stack, Text } from "@mantine/core";
import type { TaskBudget, WorkerReview } from "~/rrflow/tasks";

export interface WorkerReviewPanelProps {
	workerReview: WorkerReview;
	budget: TaskBudget | null;
	/** Whether the person approved sending the selected file as worker context. */
	sourceExportApproved: boolean;
	onSourceExportApproved: (approved: boolean) => void;
	/** Another request to the engine is under way, so nothing here may start one. */
	engaged: boolean;
	/** The task's state must be read back, or an assessment recovered, before a draft is asked for. */
	held: boolean;
	onRequestWorker: () => void;
}

/** What one worker draft would send, shown for approval before it is asked for. */
export function WorkerReviewPanel({
	workerReview,
	budget,
	sourceExportApproved,
	onSourceExportApproved,
	engaged,
	held,
	onRequestWorker,
}: WorkerReviewPanelProps) {
	return (
		<Paper
			withBorder
			p="sm"
		>
			<Stack gap="xs">
				<Text fw={650}>Selected worker: {workerReview.binding_id}</Text>
				<Text>Effort: {workerReview.effort ?? "Configured provider default"}</Text>
				<Text>
					This sends the task text for one draft under the current worker policy. The
					selected source is sent only when shown in this review. Files are not changed.
				</Text>
				{workerReview.source && (
					<>
						<Text>
							Selected file: {workerReview.source.path}. The request is capped at{" "}
							{workerReview.source.request.maximum_input_bytes} bytes; the observed
							file contains {workerReview.source.bytes} bytes.
						</Text>
						<Text size="sm">
							This typed inventory read is a stored observation at cursor{" "}
							{workerReview.source.read_cursor}, not a claim about current-head
							membership or permission. RRFlow rechecks current eligibility at
							dispatch.
						</Text>
						<Checkbox
							checked={sourceExportApproved}
							disabled={engaged}
							onChange={(event) =>
								onSourceExportApproved(event.currentTarget.checked)
							}
							label="I approve sending this selected file as worker context under the current RRFlow source-export policy."
						/>
						<Code
							block
						>{`Entry: ${workerReview.source.request.entry_identity}\nContent SHA-256: ${workerReview.source.request.expected_content_sha256}\nQuery read manifest: ${workerReview.source.read_manifest_sha256}\nQuery identity version: ${workerReview.source.result_identity_version}`}</Code>
					</>
				)}
				<Code
					block
				>{`Selection: ${workerReview.selection_attempt_id}\nTask: ${workerReview.task_sha256}\nConfiguration: ${workerReview.configuration_sha256}`}</Code>
				<Button
					disabled={
						engaged ||
						held ||
						!budget ||
						Boolean(
							budget.stopped ||
								budget.active_attempt ||
								budget.execution_may_continue,
						) ||
						Boolean(workerReview.source && !sourceExportApproved)
					}
					onClick={onRequestWorker}
				>
					Request worker draft
				</Button>
			</Stack>
		</Paper>
	);
}
