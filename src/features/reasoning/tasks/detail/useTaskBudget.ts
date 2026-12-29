import { message, positiveInteger, preservesBudgetHistory } from "./task-rules";
import type { TaskDetailState } from "./useTaskDetailState";

/** The task's budget and its run: reading it back, configuring, preparing, stopping and resuming. */
export function useTaskBudget(state: TaskDetailState) {
	const {
		client,
		task,
		workerDraftCache,
		setReading,
		setError,
		setWorker,
		setRepeatedWorkResumeApproved,
		setBudget,
		setBudgetRead,
		attempt,
		setAttemptStatus,
		setProposal,
		setWorkerReview,
		setNeedsReadback,
		setBusy,
		setSourceExportApproved,
		steps,
		stepMs,
		runMs,
		setPrepared,
		budget,
		budgetRead,
		busy,
		reading,
		sending,
		needsReadback,
		hasAssessmentRecovery,
		repeatedWorkResumeApproved,
	} = state;
	async function refresh() {
		const generation = workerDraftCache.current.begin(true);
		setReading(true);
		setError("");
		setWorker(null);
		try {
			const result = await client.task({ action: "budget", task_id: task.id });
			if (result.kind !== "budget") throw new Error("Unexpected budget response");
			if (!workerDraftCache.current.isCurrent(generation)) return;
			setRepeatedWorkResumeApproved(false);
			setBudget(result.budget);
			setBudgetRead(true);
			if (attempt) {
				const read = await client.task({
					action: "attempt",
					task_id: task.id,
					attempt_id: attempt,
				});
				if (read.kind !== "attempt") throw new Error("Unexpected attempt response");
				if (!workerDraftCache.current.isCurrent(generation)) return;
				setAttemptStatus(
					read.status === "accepted" && !read.worker
						? "Attempt read; no worker output is available to this session."
						: (read.status ?? "No attempt is recorded; acceptance remains unconfirmed"),
				);
				setProposal(read.proposal);
				if (workerDraftCache.current.commit(generation, read.worker)) {
					setWorker(read.worker);
				}
				setWorkerReview(null);
				setNeedsReadback(
					!read.status ||
						read.status === "reserved" ||
						Boolean(
							result.budget?.execution_may_continue || result.budget?.active_attempt,
						),
				);
			} else {
				if (!workerDraftCache.current.isCurrent(generation)) return;
				setNeedsReadback(
					Boolean(result.budget?.execution_may_continue || result.budget?.active_attempt),
				);
			}
		} catch (e) {
			if (workerDraftCache.current.isCurrent(generation)) {
				setBudgetRead(false);
				setNeedsReadback(true);
				setWorker(null);
				if (attempt) {
					setAttemptStatus(
						"Attempt access could not be confirmed; the result may not be authorized or available.",
					);
				}
				setError(message(e));
			}
		} finally {
			if (workerDraftCache.current.isCurrent(generation)) setReading(false);
		}
	}
	async function configure() {
		setBusy(true);
		setError("");
		setWorkerReview(null);
		setSourceExportApproved(false);
		try {
			const result = await client.task({
				action: "configure",
				task_id: task.id,
				limits: {
					max_steps: positiveInteger(steps),
					max_step_elapsed_ms: positiveInteger(stepMs),
					max_run_elapsed_ms: positiveInteger(runMs),
				},
			});
			if (result.kind !== "budget") throw new Error("Unexpected budget response");
			setRepeatedWorkResumeApproved(false);
			setBudget(result.budget);
			setBudgetRead(true);
		} catch (e) {
			setBudgetRead(false);
			setError(`${message(e)}. Read the budget before another change.`);
		} finally {
			setBusy(false);
		}
	}
	async function prepare() {
		setBusy(true);
		setError("");
		setPrepared(null);
		try {
			const result = await client.task({ action: "prepare", task_id: task.id });
			if (result.kind !== "prepared") throw new Error("Unexpected preparation response");
			setPrepared(result);
		} catch (e) {
			setError(message(e));
		} finally {
			setBusy(false);
		}
	}
	async function stop() {
		if (!budget) return;
		setBusy(true);
		setError("");
		try {
			const result = await client.task({
				action: "stop",
				task_id: task.id,
				expected_budget_sha256: budget.sha256,
			});
			if (result.kind !== "budget") throw new Error("Unexpected Stop response");
			setRepeatedWorkResumeApproved(false);
			setBudget(result.budget);
			setPrepared(null);
			setWorkerReview(null);
		} catch (e) {
			setError(`${message(e)}. Refresh the budget; Stop may need its latest digest.`);
		} finally {
			setBusy(false);
		}
	}
	async function resume() {
		if (
			!budget ||
			!budgetRead ||
			busy ||
			reading ||
			sending.current ||
			needsReadback ||
			hasAssessmentRecovery
		)
			return;
		if (budget.stopped === "repeated_work" && !repeatedWorkResumeApproved) return;
		sending.current = true;
		setBusy(true);
		setError("");
		setPrepared(null);
		setWorkerReview(null);
		setSourceExportApproved(false);
		setNeedsReadback(true);
		try {
			const result = await client.task({
				action: "resume",
				task_id: task.id,
				expected_budget_sha256: budget.sha256,
			});
			if (result.kind !== "budget" || !result.budget) {
				throw new Error("Unexpected resume response");
			}
			if (!preservesBudgetHistory(budget, result.budget)) {
				setBudgetRead(false);
				throw new Error(
					"Resume changed the original budget or repeated-work history; read it back before continuing.",
				);
			}
			setRepeatedWorkResumeApproved(false);
			setBudget(result.budget);
			setNeedsReadback(false);
		} catch (e) {
			setBudgetRead(false);
			setError(
				`${message(e)}. Resume may have completed. Read the budget before another change.`,
			);
		} finally {
			sending.current = false;
			setBusy(false);
		}
	}
	return { refresh, configure, prepare, stop, resume };
}
