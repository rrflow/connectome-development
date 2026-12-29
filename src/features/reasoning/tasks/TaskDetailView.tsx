import {
	Alert,
	Badge,
	Button,
	Checkbox,
	Code,
	Group,
	Paper,
	Stack,
	Text,
	TextInput,
	Title,
} from "@mantine/core";

import { ControllerReview } from "./ControllerReview";

import { useTaskDetail } from "./detail/useTaskDetail";
import type { TaskDetailProps } from "./detail/useTaskDetailState";
import { TaskAssessmentPanel } from "./TaskAssessmentPanel";
import { TaskBudgetPanel } from "./TaskBudgetPanel";
import { TaskProposalPanel } from "./TaskProposalPanel";
import { WorkerDraftView } from "./WorkerDraftView";
import { WorkerReviewPanel } from "./WorkerReviewPanel";

/** One open task: its budget, its assessment, the endpoint proposed for it and the worker's draft. */
export function TaskDetail(props: TaskDetailProps) {
	const detail = useTaskDetail(props);
	const {
		task,
		assessmentRecovery,
		budget,
		reading,
		busy,
		budgetRead,
		proposing,
		needsReadback,
		hasAssessmentRecovery,
		canResume,
		repeatedWorkResumeApproved,
		setRepeatedWorkResumeApproved,
		error,
		steps,
		stepMs,
		runMs,
		setSteps,
		setStepMs,
		setRunMs,
		setSourceExportApproved,
		setWorkerReview,
		setWorker,
		prepared,
		attempt,
		setAttempt,
		setProposal,
		setAttemptStatus,
		setNeedsReadback,
		attemptStatus,
		workerReview,
		sourceExportApproved,
		worker,
		refresh,
		stop,
		resume,
		configure,
		prepare,
		propose,
		requestWorker,
	} = detail;
	return (
		<Paper
			withBorder
			p="md"
		>
			<Stack>
				<Title order={4}>{task.title}</Title>
				<Badge>{task.status}</Badge>
				<Text>{task.goal}</Text>
				<details>
					<summary>Task identity details</summary>
					<Code>{task.id}</Code>
					{budget?.active_attempt && <Code>Active attempt: {budget.active_attempt}</Code>}
				</details>
				{assessmentRecovery && assessmentRecovery.task_id !== task.id && (
					<Alert title="A saved assessment needs checking">
						Use Open saved assessment task to check its current engine status before
						starting another controller request.
					</Alert>
				)}
				<Group>
					<Button
						loading={reading}
						disabled={busy}
						onClick={() => void refresh()}
					>
						Read budget and attempt
					</Button>
					<Button
						color="red"
						disabled={!budget || busy || Boolean(budget.stopped)}
						onClick={() => void stop()}
					>
						Stop task budget
					</Button>
					<Button
						disabled={
							!budgetRead ||
							!budget ||
							busy ||
							reading ||
							proposing ||
							needsReadback ||
							hasAssessmentRecovery ||
							task.status !== "open" ||
							Boolean(budget.active_attempt) ||
							budget.execution_may_continue ||
							!canResume ||
							(budget.stopped === "repeated_work" && !repeatedWorkResumeApproved)
						}
						onClick={() => void resume()}
					>
						Resume task budget
					</Button>
				</Group>
				{budget?.stopped === "repeated_work" && (
					<Checkbox
						checked={repeatedWorkResumeApproved}
						disabled={
							busy ||
							reading ||
							needsReadback ||
							Boolean(budget.active_attempt) ||
							budget.execution_may_continue
						}
						onChange={(event) =>
							setRepeatedWorkResumeApproved(event.currentTarget.checked)
						}
						label="I reviewed this repeated-work stop. Resume does not reset the original deadline, effort or repetition history; unchanged work may be stopped again before dispatch."
					/>
				)}
				<Text
					size="sm"
					c="dimmed"
				>
					Resume keeps the original deadline and spent effort. It does not run a model.
					Review current inputs before requesting new work.
				</Text>
				{error && (
					<Alert
						color="red"
						title="Controller operation"
					>
						{error}
					</Alert>
				)}
				<TaskBudgetPanel
					budget={budget}
					budgetRead={budgetRead}
					limits={{ steps, stepMs, runMs }}
					onLimits={(limits) => {
						setSteps(limits.steps);
						setStepMs(limits.stepMs);
						setRunMs(limits.runMs);
					}}
					engaged={busy || proposing}
					onConfigure={() => void configure()}
				/>
				<TaskAssessmentPanel detail={detail} />
				<Button
					variant="light"
					disabled={busy || proposing || task.status !== "open"}
					onClick={() => void prepare()}
				>
					Review controller inputs
				</Button>
				{prepared && (
					<ControllerReview
						prepared={prepared}
						disabled={
							Boolean(prepared.unavailable) ||
							!budget ||
							Boolean(
								budget.stopped ||
									budget.active_attempt ||
									budget.execution_may_continue,
							) ||
							busy ||
							proposing ||
							reading ||
							needsReadback
						}
						onPropose={() => void propose()}
					/>
				)}
				{proposing && (
					<Text role="status">
						Waiting for the engine. Budget reads and Stop remain available.
					</Text>
				)}
				<TextInput
					label="Attempt ID for readback"
					value={attempt}
					disabled={proposing || reading}
					onChange={(e) => {
						setAttempt(e.currentTarget.value);
						setProposal(null);
						setWorker(null);
						setWorkerReview(null);
						setAttemptStatus("");
						setNeedsReadback(true);
					}}
				/>
				{attemptStatus && <Text role="status">{attemptStatus}</Text>}
				{needsReadback && (
					<Text>
						Readback is required before another model call. Missing output is not
						permission to repeat inference.
					</Text>
				)}
				<TaskProposalPanel detail={detail} />
				{workerReview && (
					<WorkerReviewPanel
						workerReview={workerReview}
						budget={budget}
						sourceExportApproved={sourceExportApproved}
						onSourceExportApproved={setSourceExportApproved}
						engaged={busy || proposing || reading}
						held={needsReadback || hasAssessmentRecovery}
						onRequestWorker={() => void requestWorker()}
					/>
				)}
				{worker && <WorkerDraftView worker={worker} />}
			</Stack>
		</Paper>
	);
}
