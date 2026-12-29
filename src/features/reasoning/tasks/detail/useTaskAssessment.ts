import { RrdRuntimeClient } from "~/rrflow/runtime";
import { readTaskRecovery, type TaskWorkerSourceRequest } from "~/rrflow/tasks";
import { assessmentDescriptor, message, supportsTaskAssessmentOperations } from "./task-rules";
import type { TaskDetailState } from "./useTaskDetailState";

/** A task's assessment: preparing it, asking for it, and reading it back, with recovery of one that was asked for. */
export function useTaskAssessment(state: TaskDetailState) {
	const {
		task,
		client,
		instance,
		onAssessmentRecoveryChange,
		assessmentRecovery,
		assessmentRecoveryKey,
		setAssessmentAttempt,
		readAssessmentRef,
		setError,
		assessmentGeneration,
		setAssessmentBusy,
		setAssessmentOutput,
		setAssessmentPrepared,
		setAssessmentExportApproved,
		setSourceInventory,
		setSelectedSourceIdentity,
		assessmentAttempt,
		setAssessmentStatus,
		setRepeatedWorkResumeApproved,
		setBudget,
		setBudgetRead,
		setNeedsReadback,
		assessmentPrepared,
		budget,
		sending,
		needsReadback,
		reading,
		sourceInventory,
		selectedSourceIdentity,
		assessmentExportApproved,
		assessmentMode,
		assessmentProposition,
		assessmentQuestion,
		assessmentOptions,
		assessmentRubric,
		assessmentMinimum,
		assessmentMaximum,
		assessmentDirection,
		practiceText,
		setProposing,
	} = state;
	async function prepareAssessment() {
		const generation = ++assessmentGeneration.current;
		setAssessmentBusy(true);
		setAssessmentOutput(null);
		setAssessmentPrepared(null);
		setAssessmentExportApproved(false);
		setError("");
		try {
			const current = await client.current();
			if (!current || current.instance !== instance)
				throw new Error("The current engine session changed; reconnect before assessment.");
			const catalogue = await new RrdRuntimeClient(
				current.endpoint,
				current.instance,
			).catalogue();
			if (!supportsTaskAssessmentOperations(catalogue))
				throw new Error(
					"This RRFlow version does not expose both supported task assessment operations.",
				);
			const result = await client.task({ action: "prepare_assessment", task_id: task.id });
			if (result.kind !== "assessment_prepared")
				throw new Error("Unexpected assessment preparation response");
			if (generation !== assessmentGeneration.current) return;
			setAssessmentPrepared(result);
			setSourceInventory(result.inventory);
			setSelectedSourceIdentity(null);
		} catch (e) {
			if (generation === assessmentGeneration.current) setError(message(e));
		} finally {
			if (generation === assessmentGeneration.current) setAssessmentBusy(false);
		}
	}
	async function readAssessment(id = assessmentAttempt) {
		if (!id.trim()) {
			setError("Enter the recorded assessment attempt ID before protected readback.");
			return;
		}
		const generation = ++assessmentGeneration.current;
		setAssessmentBusy(true);
		setAssessmentOutput(null);
		setAssessmentStatus("Reading the protected assessment projection under current policy…");
		try {
			const budgetResult = await client.task({ action: "budget", task_id: task.id });
			if (budgetResult.kind !== "budget")
				throw new Error("Unexpected budget response during assessment recovery");
			if (generation !== assessmentGeneration.current) return;
			setRepeatedWorkResumeApproved(false);
			setBudget(budgetResult.budget);
			setBudgetRead(true);
			const saved = readTaskRecovery(assessmentRecoveryKey);
			if (saved?.task_id === task.id && saved.attempt_id === id) {
				const attemptResult = await client.task({
					action: "attempt",
					task_id: task.id,
					attempt_id: id,
				});
				if (generation !== assessmentGeneration.current) return;
				if (attemptResult.kind !== "attempt")
					throw new Error("Unexpected assessment attempt readback");
				const terminalAttempt =
					attemptResult.status === "accepted" ||
					attemptResult.status === "stopped" ||
					attemptResult.status === "invalidated";
				const safeBudget =
					budgetResult.budget !== null &&
					!budgetResult.budget?.execution_may_continue &&
					!budgetResult.budget?.active_attempt;
				if (terminalAttempt && safeBudget) {
					const stillSaved = readTaskRecovery(assessmentRecoveryKey);
					if (stillSaved?.task_id === task.id && stillSaved.attempt_id === id) {
						localStorage.removeItem(assessmentRecoveryKey);
						onAssessmentRecoveryChange(null);
					}
				}
			}
			const remainingRecovery = readTaskRecovery(assessmentRecoveryKey);
			setNeedsReadback(
				Boolean(
					budgetResult.budget?.execution_may_continue ||
						budgetResult.budget?.active_attempt ||
						remainingRecovery,
				),
			);
			const result = await client.task({
				action: "assessment",
				task_id: task.id,
				attempt_id: id,
			});
			if (result.kind !== "assessment")
				throw new Error("Unexpected assessment read response");
			if (generation !== assessmentGeneration.current) return;
			if (
				result.assessment &&
				(result.assessment.task_id !== task.id || result.assessment.attempt_id !== id)
			)
				throw new Error(
					"Assessment readback changed the requested task or attempt identity",
				);
			setAssessmentOutput(result.assessment);
			setAssessmentStatus(
				result.assessment
					? "Protected assessment read complete."
					: "No accepted assessment is available to this session.",
			);
		} catch (e) {
			if (generation === assessmentGeneration.current) {
				setAssessmentOutput(null);
				setAssessmentStatus(
					"Protected read was denied or unavailable; no prior assessment is shown.",
				);
				setError(message(e));
			}
		} finally {
			if (generation === assessmentGeneration.current) setAssessmentBusy(false);
		}
	}
	readAssessmentRef.current = readAssessment;
	async function requestAssessment() {
		if (
			localStorage.getItem(assessmentRecoveryKey) ||
			assessmentRecovery ||
			!assessmentPrepared ||
			!budget ||
			sending.current ||
			needsReadback ||
			reading
		) {
			if (localStorage.getItem(assessmentRecoveryKey) || assessmentRecovery)
				setError("Check the saved assessment attempt before starting another request.");
			return;
		}
		sending.current = true;
		const initialGeneration = assessmentGeneration.current;
		const selected = sourceInventory?.entries.find(
			(entry) => entry.entry_identity === selectedSourceIdentity,
		);
		if (!selected) {
			sending.current = false;
			setError("Select one currently listed source file before requesting an assessment.");
			return;
		}
		if (!assessmentExportApproved) {
			sending.current = false;
			setError("Confirm source and practice export before requesting the assessment.");
			return;
		}
		if (assessmentPrepared.unavailable || !assessmentPrepared.maximum_input_bytes) {
			sending.current = false;
			setError(assessmentPrepared.unavailable ?? "Assessment policy is unavailable.");
			return;
		}
		let dispatchedAttempt = false;
		try {
			const descriptor = assessmentDescriptor(assessmentMode, {
				proposition: assessmentProposition,
				question: assessmentQuestion,
				options: assessmentOptions,
				rubric: assessmentRubric,
				minimum: assessmentMinimum,
				maximum: assessmentMaximum,
				direction: assessmentDirection,
			});
			if (assessmentMode === "binary" && !assessmentProposition.trim())
				throw new Error("Enter a proposition to assess.");
			if (
				assessmentMode === "choice" &&
				(!assessmentQuestion.trim() ||
					!("options" in descriptor) ||
					descriptor.options.length < 2)
			)
				throw new Error("Enter a question and at least two choice labels, one per line.");
			if (
				assessmentMode === "score" &&
				(!assessmentRubric.trim() ||
					!assessmentMinimum.trim() ||
					!assessmentMaximum.trim() ||
					!Number.isFinite(Number(assessmentMinimum)) ||
					!Number.isFinite(Number(assessmentMaximum)) ||
					Number(assessmentMinimum) >= Number(assessmentMaximum))
			)
				throw new Error("Enter a rubric and finite ordered score bounds.");
			const practiceBytes = new TextEncoder().encode(practiceText);
			if (!practiceText.trim() || practiceBytes.length > 65_536)
				throw new Error(
					"Practice text is required and must be at most 65,536 UTF-8 bytes.",
				);
			const policyLimit = BigInt(assessmentPrepared.maximum_input_bytes);
			const fileBytes = BigInt(selected.bytes);
			const maximumInputBytes = Number(fileBytes < policyLimit ? fileBytes : policyLimit);
			if (!Number.isSafeInteger(maximumInputBytes) || maximumInputBytes < 1)
				throw new Error("The selected source has no admissible byte range.");
			const source: TaskWorkerSourceRequest = {
				contract_version: 1,
				entry_identity: selected.entry_identity,
				expected_content_sha256: selected.content_sha256,
				maximum_input_bytes: maximumInputBytes,
			};
			if (
				initialGeneration !== assessmentGeneration.current ||
				!assessmentExportApproved ||
				selectedSourceIdentity !== selected.entry_identity
			) {
				throw new Error("Assessment inputs or export approval changed before dispatch.");
			}
			const id = crypto.randomUUID();
			localStorage.setItem(
				assessmentRecoveryKey,
				JSON.stringify({ task_id: task.id, attempt_id: id }),
			);
			onAssessmentRecoveryChange({ task_id: task.id, attempt_id: id });
			setAssessmentAttempt(id);
			setAssessmentOutput(null);
			setAssessmentStatus(
				"Assessment request pending. Read this attempt; do not repeat if the reply is lost.",
			);
			setError("");
			const generation = ++assessmentGeneration.current;
			dispatchedAttempt = true;
			setProposing(true);
			setNeedsReadback(true);
			setAssessmentBusy(true);
			const result = await client.task({
				action: "assess",
				task_id: task.id,
				attempt_id: id,
				expected_task_sha256: assessmentPrepared.task_sha256,
				expected_configuration_sha256: assessmentPrepared.configuration_sha256,
				source,
				descriptor,
				practice_text: practiceText,
			});
			if (generation !== assessmentGeneration.current) return;
			if (result.kind === "not_dispatched") {
				const saved = readTaskRecovery(assessmentRecoveryKey);
				if (saved?.task_id === task.id && saved.attempt_id === id) {
					localStorage.removeItem(assessmentRecoveryKey);
					onAssessmentRecoveryChange(null);
				}
				setAssessmentAttempt("");
				setAssessmentStatus(`Not dispatched: ${result.reason}`);
				setNeedsReadback(false);
				return;
			}
			if (result.kind !== "assessment" || !result.assessment)
				throw new Error("Unexpected assessment response");
			if (result.assessment.task_id !== task.id || result.assessment.attempt_id !== id)
				throw new Error(
					"Assessment response changed the requested task or attempt identity",
				);
			await readAssessment(id);
		} catch (e) {
			setAssessmentOutput(null);
			if (dispatchedAttempt) {
				setAssessmentStatus(
					"Outcome may be unknown. Read the recorded assessment attempt before any further call.",
				);
				setError(
					`${message(e)}. Do not dispatch this assessment again; read back its attempt.`,
				);
			} else {
				setError(message(e));
			}
		} finally {
			sending.current = false;
			setProposing(false);
			setAssessmentBusy(false);
		}
	}
	return { prepareAssessment, readAssessment, requestAssessment };
}
