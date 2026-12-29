import { readTaskRecovery, type TaskWorkerSourceRequest } from "~/rrflow/tasks";
import { message } from "./task-rules";
import type { TaskDetailState } from "./useTaskDetailState";

/** The worker's side of a task: proposing an endpoint, choosing a source, reviewing and requesting a draft. */
export function useTaskWorker(state: TaskDetailState) {
	const {
		recoveryKey,
		task,
		client,
		prepared,
		sending,
		needsReadback,
		hasAssessmentRecovery,
		reading,
		setProposing,
		setError,
		setProposal,
		setWorker,
		setWorkerReview,
		setSourceExportApproved,
		setAttempt,
		setNeedsReadback,
		setAttemptStatus,
		setPrepared,
		proposal,
		workerDraftCache,
		setBusy,
		sourceInventory,
		selectedSourceIdentity,
		setSourceError,
		setSourceInventory,
		setSelectedSourceIdentity,
		workerReview,
		sourceExportApproved,
	} = state;
	async function propose() {
		if (!prepared || sending.current || needsReadback || hasAssessmentRecovery || reading)
			return;
		sending.current = true;
		setProposing(true);
		setError("");
		setProposal(null);
		setWorker(null);
		setWorkerReview(null);
		setSourceExportApproved(false);
		try {
			const id = crypto.randomUUID();
			// Persist coordinates before IPC. A storage failure prevents dispatch.
			localStorage.setItem(recoveryKey, JSON.stringify({ task_id: task.id, attempt_id: id }));
			setAttempt(id);
			setNeedsReadback(true);
			setAttemptStatus("Request pending; read back this attempt if the reply is lost");
			const result = await client.task({
				action: "propose",
				task_id: task.id,
				attempt_id: id,
				expected_task_sha256: prepared.task_sha256,
				expected_configuration_sha256: prepared.configuration_sha256,
			});
			if (result.kind === "not_dispatched") {
				setAttemptStatus(`Not dispatched: ${result.reason}`);
				setNeedsReadback(false);
				const saved = readTaskRecovery(recoveryKey);
				if (saved?.attempt_id === id) localStorage.removeItem(recoveryKey);
				setAttempt("");
				return;
			}
			if (result.kind !== "proposal") throw new Error("Unexpected proposal response");
			setProposal(result.proposal);
			setAttemptStatus("Proposal accepted; refresh the budget and attempt to reconcile");
		} catch (e) {
			setError(
				`${message(e)}. Do not retry inference automatically. Read back the recorded attempt and budget.`,
			);
		} finally {
			sending.current = false;
			setProposing(false);
			setPrepared(null);
		}
	}
	async function reviewWorker() {
		if (!proposal || needsReadback || hasAssessmentRecovery || sending.current) return;
		const generation = workerDraftCache.current.begin();
		setBusy(true);
		setError("");
		setWorkerReview(null);
		setSourceExportApproved(false);
		try {
			const selectedSource = sourceInventory?.entries.find(
				(entry) => entry.entry_identity === selectedSourceIdentity,
			);
			const source: TaskWorkerSourceRequest | null = selectedSource
				? {
						contract_version: 1,
						entry_identity: selectedSource.entry_identity,
						expected_content_sha256: selectedSource.content_sha256,
						maximum_input_bytes: Number(BigInt(selectedSource.bytes) || 1n),
					}
				: null;
			const result = await client.task({
				action: "prepare_worker",
				task_id: task.id,
				selection_attempt_id: proposal.attempt_id,
				source,
			});
			if (result.kind !== "worker_prepared")
				throw new Error("Unexpected worker review response");
			if (!workerDraftCache.current.isCurrent(generation)) return;
			if (source) {
				const reviewed = result.review.source;
				if (
					!reviewed ||
					reviewed.request.entry_identity !== source.entry_identity ||
					reviewed.request.expected_content_sha256 !== source.expected_content_sha256 ||
					reviewed.request.maximum_input_bytes !== source.maximum_input_bytes ||
					reviewed.path !== selectedSource?.path ||
					reviewed.bytes !== selectedSource?.bytes
				) {
					throw new Error("Native worker review changed the selected source fields");
				}
			}
			if (!source && result.review.source) {
				throw new Error("Native worker review added an unselected source");
			}
			setWorkerReview(result.review);
		} catch (e) {
			if (workerDraftCache.current.isCurrent(generation)) setError(message(e));
		} finally {
			if (workerDraftCache.current.isCurrent(generation)) setBusy(false);
		}
	}
	async function readSources() {
		const generation = workerDraftCache.current.begin(true);
		setSourceError("");
		setSourceInventory(null);
		setSelectedSourceIdentity(null);
		setSourceExportApproved(false);
		setWorkerReview(null);
		setWorker(null);
		try {
			const result = await client.task({ action: "sources", task_id: task.id });
			if (result.kind !== "sources") throw new Error("Unexpected source inventory response");
			if (workerDraftCache.current.isCurrent(generation))
				setSourceInventory(result.inventory);
		} catch (e) {
			if (workerDraftCache.current.isCurrent(generation)) {
				setSourceInventory(null);
				setSourceError(message(e));
			}
		}
	}
	async function requestWorker() {
		if (!workerReview || sending.current || needsReadback || hasAssessmentRecovery || reading)
			return;
		if (workerReview.source && !sourceExportApproved) {
			setError("Confirm the selected source export before requesting the worker draft.");
			return;
		}
		const generation = workerDraftCache.current.begin(true);
		sending.current = true;
		setProposing(true);
		setError("");
		setWorker(null);
		try {
			const id = crypto.randomUUID();
			localStorage.setItem(recoveryKey, JSON.stringify({ task_id: task.id, attempt_id: id }));
			setAttempt(id);
			setNeedsReadback(true);
			setAttemptStatus("Worker request pending; read back this attempt if the reply is lost");
			const result = await client.task({
				action: "work",
				task_id: task.id,
				attempt_id: id,
				selection_attempt_id: workerReview.selection_attempt_id,
				expected_selection_sha256: workerReview.selection_sha256,
				expected_task_sha256: workerReview.task_sha256,
				expected_configuration_sha256: workerReview.configuration_sha256,
				source: workerReview.source?.request ?? null,
			});
			if (!workerDraftCache.current.isCurrent(generation)) return;
			if (result.kind === "not_dispatched") {
				setAttemptStatus(`Not dispatched: ${result.reason}`);
				setNeedsReadback(false);
				const saved = readTaskRecovery(recoveryKey);
				if (saved?.attempt_id === id) localStorage.removeItem(recoveryKey);
				setAttempt("");
				return;
			}
			if (result.kind !== "worker") throw new Error("Unexpected worker response");
			const expectedSource = workerReview.source?.request;
			const observedSource = result.worker.source;
			if (
				(expectedSource &&
					(!observedSource ||
						observedSource.entry_identity !== expectedSource.entry_identity ||
						observedSource.content_sha256 !==
							expectedSource.expected_content_sha256)) ||
				(!expectedSource && observedSource)
			) {
				throw new Error("Worker result source provenance differs from the reviewed source");
			}
			setWorker(result.worker);
			setAttemptStatus("Worker draft retained; read the budget and attempt to confirm state");
		} catch (e) {
			if (workerDraftCache.current.isCurrent(generation)) {
				setWorker(null);
				setError(
					`${message(e)}. Read back this worker attempt and budget before any further call.`,
				);
			}
		} finally {
			sending.current = false;
			// Refresh may supersede disclosure while the native worker request is
			// still running. A stale result cannot restore text, but it must release
			// this component's in-flight state after the call settles.
			setProposing(false);
			if (workerDraftCache.current.isCurrent(generation)) {
				setWorkerReview(null);
				setPrepared(null);
			}
		}
	}
	return { propose, reviewWorker, readSources, requestWorker };
}
