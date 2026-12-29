import {
	Alert,
	Button,
	Checkbox,
	Code,
	Paper,
	Select,
	Stack,
	Text,
	TextInput,
	Title,
} from "@mantine/core";
import { Explained } from "~/ui/Explained";
import { AssessmentQuestionForm } from "./AssessmentQuestionForm";
import { assessmentOutcomeText } from "./detail/task-rules";
import type { TaskDetail } from "./detail/useTaskDetail";

/** A task's assessment: its source, its question, the request, and what the engine answered. */
export function TaskAssessmentPanel({ detail }: { detail: TaskDetail }) {
	const {
		assessmentBusy,
		assessmentPrepared,
		busy,
		proposing,
		reading,
		needsReadback,
		prepareAssessment,
		selectedSourceIdentity,
		workerDraftCache,
		invalidateAssessment,
		setSelectedSourceIdentity,
		setSourceExportApproved,
		setAssessmentExportApproved,
		setWorkerReview,
		setWorker,
		selectedSource,
		question,
		setQuestion,
		assessmentExportApproved,
		assessmentAttempt,
		assessmentBudgetAvailable,
		requestAssessment,
		readAssessment,
		setAssessmentAttempt,
		setAssessmentStatus,
		assessmentStatus,
		assessmentOutput,
	} = detail;
	return (
		<Paper
			withBorder
			p="md"
		>
			<Stack>
				<Explained help="Choose one assessment and a source file under the current task budget. Results are advisory, not correctness verdicts.">
					<Title order={4}>Assess a source file</Title>
				</Explained>
				<Button
					variant="light"
					loading={assessmentBusy && !assessmentPrepared}
					disabled={busy || proposing || reading || needsReadback}
					onClick={() => void prepareAssessment()}
				>
					Review current policy and source files
				</Button>
				{assessmentPrepared && (
					<>
						<Text>
							Destination:{" "}
							{assessmentPrepared.controller_destination ?? "Unavailable"} · Policy:{" "}
							{assessmentPrepared.allow_network ? "network on" : "network off"},{" "}
							{assessmentPrepared.allow_source_export
								? "source export on"
								: "source export off"}
							,{" "}
							{assessmentPrepared.allow_context_export
								? "context export on"
								: "context export off"}
						</Text>
						{assessmentPrepared.maximum_input_bytes && (
							<Text>
								Maximum input: {assessmentPrepared.maximum_input_bytes} bytes ·
								Maximum response: {assessmentPrepared.maximum_response_bytes} bytes
								· Request window:{" "}
								{assessmentPrepared.wait_timeout_ms ?? "unavailable"} ms
							</Text>
						)}
						<details>
							<summary>Assessment provenance details</summary>
							<Code
								block
							>{`Controller binding: ${assessmentPrepared.controller_binding_id ?? "unavailable"}\nTask digest: ${assessmentPrepared.task_sha256}\nConfiguration digest: ${assessmentPrepared.configuration_sha256}\nDeclaration: caller-authored ad hoc input; not an imported SWAG template`}</Code>
						</details>
						{assessmentPrepared.unavailable && (
							<Alert color="orange">
								{assessmentPrepared.unavailable} The assessment stays unavailable;
								no alternate operation is attempted.
							</Alert>
						)}
						{assessmentPrepared.inventory && (
							<>
								<Text size="sm">
									RRFlow checks current source eligibility and export permission
									before dispatch.
								</Text>
								<Select
									label="Source file"
									placeholder="Choose one source file"
									data={assessmentPrepared.inventory.entries.map((entry) => ({
										value: entry.entry_identity,
										label: `${entry.path} · ${entry.bytes} bytes`,
									}))}
									value={selectedSourceIdentity}
									allowDeselect={false}
									searchable
									disabled={busy || proposing || reading || assessmentBusy}
									onChange={(value) => {
										workerDraftCache.current.clear();
										invalidateAssessment();
										setSelectedSourceIdentity(value);
										setSourceExportApproved(false);
										setAssessmentExportApproved(false);
										setWorkerReview(null);
										setWorker(null);
									}}
								/>
								{(assessmentPrepared.inventory.truncated ||
									assessmentPrepared.inventory.incomplete_rows > 0 ||
									assessmentPrepared.inventory.unavailable_rows > 0 ||
									assessmentPrepared.inventory.oversized_rows > 0) && (
									<Alert
										color="orange"
										title="Inventory view is incomplete"
									>
										{assessmentPrepared.inventory.truncated &&
											"The query was truncated or reached its row cap. "}
										{assessmentPrepared.inventory.incomplete_rows > 0 &&
											`${assessmentPrepared.inventory.incomplete_rows} malformed rows were omitted. `}
										{assessmentPrepared.inventory.unavailable_rows > 0 &&
											`${assessmentPrepared.inventory.unavailable_rows} rows lacked typed source metadata and remain unselectable. `}
										{assessmentPrepared.inventory.oversized_rows > 0 &&
											`${assessmentPrepared.inventory.oversized_rows} files exceeded the request cap. `}
									</Alert>
								)}
								{selectedSource && (
									<Text size="sm">
										Selected: {selectedSource.path} · {selectedSource.bytes}{" "}
										bytes
									</Text>
								)}
								{selectedSource && (
									<details>
										<summary>Source identity details</summary>
										<Code
											block
										>{`Entry identity: ${selectedSource.entry_identity}\nContent SHA-256: ${selectedSource.content_sha256}\nRead cursor: ${assessmentPrepared.inventory?.read_cursor ?? "unavailable"}\nRead manifest: ${assessmentPrepared.inventory?.read_manifest_sha256 ?? "unavailable"}`}</Code>
									</details>
								)}
							</>
						)}
						<AssessmentQuestionForm
							question={question}
							disabled={assessmentBusy}
							onChange={(next) => {
								invalidateAssessment();
								setQuestion(next);
							}}
						/>
						<Checkbox
							checked={assessmentExportApproved}
							disabled={assessmentBusy || busy || proposing || reading}
							onChange={(event) =>
								setAssessmentExportApproved(event.currentTarget.checked)
							}
							label="I approve sending this source and practice text to the configured controller under the current export policy."
						/>
						<Button
							loading={assessmentBusy && Boolean(assessmentAttempt)}
							disabled={
								!assessmentBudgetAvailable ||
								!assessmentPrepared.inventory ||
								Boolean(assessmentPrepared.unavailable) ||
								!selectedSource ||
								!assessmentExportApproved ||
								busy ||
								proposing ||
								reading ||
								needsReadback ||
								assessmentBusy
							}
							onClick={() => void requestAssessment()}
						>
							Request assessment
						</Button>
					</>
				)}
				{assessmentAttempt && (
					<Button
						variant="light"
						disabled={assessmentBusy}
						onClick={() => void readAssessment()}
					>
						Check assessment result
					</Button>
				)}
				<details>
					<summary>Optional recovery by attempt ID</summary>
					<TextInput
						label="Assessment attempt ID"
						value={assessmentAttempt}
						disabled={assessmentBusy}
						onChange={(event) => {
							invalidateAssessment();
							setAssessmentAttempt(event.currentTarget.value);
							setAssessmentStatus("");
						}}
					/>
					<Button
						variant="light"
						disabled={assessmentBusy || !assessmentAttempt.trim()}
						onClick={() => void readAssessment()}
					>
						Check this attempt
					</Button>
				</details>
				{assessmentStatus && <Text role="status">{assessmentStatus}</Text>}
				{assessmentOutput && (
					<Paper
						withBorder
						p="sm"
					>
						<Stack gap="xs">
							<Title order={5}>Advisory assessment report</Title>
							<Text>Result: {assessmentOutcomeText(assessmentOutput)}</Text>
							<Text size="sm">
								Advisory result; it does not determine correctness.
							</Text>
							<details>
								<summary>Evidence and provenance</summary>
								<Code
									block
								>{`Attempt: ${assessmentOutput.attempt_id}\nEndpoint alias: ${assessmentOutput.service_id}\nController binding: ${assessmentOutput.controller_binding_id}\nTask digest: ${assessmentOutput.task_sha256}\nConfiguration digest: ${assessmentOutput.configuration_sha256}\nRequest digest: ${assessmentOutput.request_sha256}\nResponse digest: ${assessmentOutput.response_sha256}\nPractice text SHA-256: ${assessmentOutput.practice_sha256}\nSource SHA-256: ${assessmentOutput.source.content_sha256}\nCaller-declared assessment identity: ${assessmentOutput.practice_identity.template_id}@${assessmentOutput.practice_identity.template_revision}\nDeclaration SHA-256: ${assessmentOutput.practice_identity.template_sha256}`}</Code>
								<Text>Input byte references</Text>
								{assessmentOutput.references.map((reference, index) => (
									<Text
										key={`${reference.input}-${reference.start_byte}-${reference.end_byte}-${index}`}
									>
										{reference.input}: bytes {reference.start_byte}–
										{reference.end_byte}; SHA-256 {reference.input_sha256}
									</Text>
								))}
							</details>
						</Stack>
					</Paper>
				)}
			</Stack>
		</Paper>
	);
}
