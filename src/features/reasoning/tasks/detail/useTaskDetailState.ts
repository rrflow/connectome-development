import { useEffect, useRef, useState } from "react";
import type { RrdSessionClient } from "~/rrflow/session";
import {
	readTaskRecovery,
	type SourceInventory,
	type TaskAssessmentOutput,
	type TaskBudget,
	type TaskProposal,
	type TaskRecovery,
	type TaskReply,
	type TaskSummary,
	type WorkerDraft,
	WorkerDraftCache,
	type WorkerReview,
} from "~/rrflow/tasks";
import { NEW_ASSESSMENT_QUESTION } from "../AssessmentQuestionForm";
import { message } from "./task-rules";

export interface TaskDetailProps {
	task: TaskSummary;
	client: RrdSessionClient;
	instance: string;
	recoveryKey: string;
	assessmentRecovery: TaskRecovery | null;
	onAssessmentRecoveryChange: (recovery: TaskRecovery | null) => void;
}

/**
 * Everything one open task's detail holds between renders, and the three effects that reset it
 * when the task or the connection changes. The actions that change it are in the hooks by duty.
 */
export function useTaskDetailState(props: TaskDetailProps) {
	const { recoveryKey, assessmentRecovery, task } = props;
	const [budget, setBudget] = useState<TaskBudget | null>(null);
	const [budgetRead, setBudgetRead] = useState(false);
	const [prepared, setPrepared] = useState<Extract<TaskReply, { kind: "prepared" }> | null>(null);
	const [proposal, setProposal] = useState<TaskProposal | null>(null);
	const [workerReview, setWorkerReview] = useState<WorkerReview | null>(null);
	const [worker, setWorker] = useState<WorkerDraft | null>(null);
	const [sourceInventory, setSourceInventory] = useState<SourceInventory | null>(null);
	const [selectedSourceIdentity, setSelectedSourceIdentity] = useState<string | null>(null);
	const [sourceExportApproved, setSourceExportApproved] = useState(false);
	const [sourceError, setSourceError] = useState("");
	const [assessmentPrepared, setAssessmentPrepared] = useState<Extract<
		TaskReply,
		{ kind: "assessment_prepared" }
	> | null>(null);
	const [question, setQuestion] = useState(NEW_ASSESSMENT_QUESTION);
	const {
		mode: assessmentMode,
		proposition: assessmentProposition,
		question: assessmentQuestion,
		options: assessmentOptions,
		rubric: assessmentRubric,
		minimum: assessmentMinimum,
		maximum: assessmentMaximum,
		direction: assessmentDirection,
		practiceText,
	} = question;
	const [assessmentExportApproved, setAssessmentExportApproved] = useState(false);
	const [assessmentAttempt, setAssessmentAttempt] = useState("");
	const [assessmentOutput, setAssessmentOutput] = useState<TaskAssessmentOutput | null>(null);
	const [assessmentStatus, setAssessmentStatus] = useState("");
	const [assessmentBusy, setAssessmentBusy] = useState(false);
	const [attempt, setAttempt] = useState("");
	const [attemptStatus, setAttemptStatus] = useState("");
	const [needsReadback, setNeedsReadback] = useState(false);
	const [repeatedWorkResumeApproved, setRepeatedWorkResumeApproved] = useState(false);
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);
	const [proposing, setProposing] = useState(false);
	const [reading, setReading] = useState(false);
	const [steps, setSteps] = useState("");
	const [stepMs, setStepMs] = useState("");
	const [runMs, setRunMs] = useState("");
	const sending = useRef(false);
	const workerDraftCache = useRef(new WorkerDraftCache());
	const assessmentGeneration = useRef(0);
	const readAssessmentRef = useRef<(id: string) => Promise<void>>(async () => {});
	const assessmentRecoveryKey = `${recoveryKey}:assessment`;
	const hasAssessmentRecovery = Boolean(
		assessmentRecovery || localStorage.getItem(assessmentRecoveryKey),
	);
	function invalidateAssessment() {
		assessmentGeneration.current += 1;
		setAssessmentOutput(null);
		setAssessmentExportApproved(false);
	}
	useEffect(() => {
		workerDraftCache.current.clear();
		setWorker(null);
		setWorkerReview(null);
		setSourceInventory(null);
		setSelectedSourceIdentity(null);
		setSourceExportApproved(false);
		setSourceError("");
		return () => {
			workerDraftCache.current.invalidate();
		};
	}, []);
	useEffect(
		() => () => {
			assessmentGeneration.current += 1;
		},
		[],
	);
	useEffect(() => {
		try {
			const saved = readTaskRecovery(recoveryKey);
			if (saved?.task_id === task.id) {
				setAttempt(saved.attempt_id);
				setNeedsReadback(true);
			}
		} catch (e) {
			setError(message(e));
		}
	}, [recoveryKey, task.id]);
	useEffect(() => {
		try {
			const saved = readTaskRecovery(assessmentRecoveryKey);
			if (saved?.task_id === task.id) {
				setAssessmentAttempt(saved.attempt_id);
				void readAssessmentRef.current(saved.attempt_id);
			}
		} catch (e) {
			setError(message(e));
		}
	}, [assessmentRecoveryKey, task.id]);
	const selectedSource = sourceInventory?.entries.find(
		(entry) => entry.entry_identity === selectedSourceIdentity,
	);
	const assessmentBudgetAvailable = Boolean(
		budget &&
			!hasAssessmentRecovery &&
			!budget.stopped &&
			!budget.active_attempt &&
			!budget.execution_may_continue &&
			BigInt(budget.reserved_steps) < BigInt(budget.max_steps) &&
			BigInt(budget.charged_elapsed_ms) < BigInt(budget.max_run_elapsed_ms),
	);
	const canResume = Boolean(
		budget?.stopped === "cancelled" ||
			budget?.stopped === "attempt_failed" ||
			budget?.stopped === "repeated_work",
	);
	return {
		...props,
		budget,
		setBudget,
		budgetRead,
		setBudgetRead,
		prepared,
		setPrepared,
		proposal,
		setProposal,
		workerReview,
		setWorkerReview,
		worker,
		setWorker,
		sourceInventory,
		setSourceInventory,
		selectedSourceIdentity,
		setSelectedSourceIdentity,
		sourceExportApproved,
		setSourceExportApproved,
		sourceError,
		setSourceError,
		assessmentPrepared,
		setAssessmentPrepared,
		question,
		setQuestion,
		assessmentMode,
		assessmentProposition,
		assessmentQuestion,
		assessmentOptions,
		assessmentRubric,
		assessmentMinimum,
		assessmentMaximum,
		assessmentDirection,
		practiceText,
		assessmentExportApproved,
		setAssessmentExportApproved,
		assessmentAttempt,
		setAssessmentAttempt,
		assessmentOutput,
		setAssessmentOutput,
		assessmentStatus,
		setAssessmentStatus,
		assessmentBusy,
		setAssessmentBusy,
		attempt,
		setAttempt,
		attemptStatus,
		setAttemptStatus,
		needsReadback,
		setNeedsReadback,
		repeatedWorkResumeApproved,
		setRepeatedWorkResumeApproved,
		error,
		setError,
		busy,
		setBusy,
		proposing,
		setProposing,
		reading,
		setReading,
		steps,
		setSteps,
		stepMs,
		setStepMs,
		runMs,
		setRunMs,
		sending,
		workerDraftCache,
		assessmentGeneration,
		readAssessmentRef,
		assessmentRecoveryKey,
		hasAssessmentRecovery,
		invalidateAssessment,
		selectedSource,
		assessmentBudgetAvailable,
		canResume,
	};
}

export type TaskDetailState = ReturnType<typeof useTaskDetailState>;
