import { useTaskAssessment } from "./useTaskAssessment";
import { useTaskBudget } from "./useTaskBudget";
import { type TaskDetailProps, useTaskDetailState } from "./useTaskDetailState";
import { useTaskWorker } from "./useTaskWorker";

/**
 * One open task's detail: its state, and the actions on it by duty. The
 * screen and its panels read from this one value.
 */
export function useTaskDetail(props: TaskDetailProps) {
	const state = useTaskDetailState(props);
	const budgetActions = useTaskBudget(state);
	const workerActions = useTaskWorker(state);
	const assessmentActions = useTaskAssessment(state);
	return { ...state, ...budgetActions, ...workerActions, ...assessmentActions };
}

export type TaskDetail = ReturnType<typeof useTaskDetail>;
