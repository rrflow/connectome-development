import { RRD_PROTOCOL, RRD_PROTOCOL_VERSION, RrdRuntimeClient } from "~/rrflow/runtime";
import {
	type AssessmentDescriptor,
	type TaskAssessmentOutput,
	type TaskBudget,
} from "~/rrflow/tasks";

export const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function supportsTaskAssessmentOperations(
	catalogue: Awaited<ReturnType<RrdRuntimeClient["catalogue"]>>,
) {
	if (catalogue.protocol !== RRD_PROTOCOL || catalogue.protocol_version !== RRD_PROTOCOL_VERSION)
		return false;
	const execute = catalogue.endpoints.find(
		(endpoint) => endpoint.operation === "task-assessment-execute",
	);
	const read = catalogue.endpoints.find(
		(endpoint) => endpoint.operation === "task-assessment-read",
	);
	return (
		execute?.method === "post" &&
		execute.authentication === "session_bearer" &&
		execute.mutation &&
		read?.method === "post" &&
		read.authentication === "session_bearer" &&
		!read.mutation
	);
}

export const positiveInteger = (value: string) => {
	const number = Number(value);
	if (!/^\d+$/.test(value) || !Number.isSafeInteger(number) || number <= 0)
		throw new Error("Budget fields must be positive whole numbers");
	return number;
};

export function assessmentDescriptor(
	mode: string,
	fields: {
		proposition: string;
		question: string;
		options: string;
		rubric: string;
		minimum: string;
		maximum: string;
		direction: "higher_is_better" | "lower_is_better";
	},
): AssessmentDescriptor {
	if (mode === "binary") return { mode, proposition: fields.proposition.trim() };
	if (mode === "choice") {
		const options = fields.options
			.split("\n")
			.map((description) => description.trim())
			.filter(Boolean)
			.map((description, index) => ({ id: `option-${index + 1}`, description }));
		return { mode, question: fields.question.trim(), options };
	}
	return {
		mode: "score",
		rubric: fields.rubric.trim(),
		minimum: Number(fields.minimum),
		maximum: Number(fields.maximum),
		direction: fields.direction,
	};
}

export function assessmentOutcomeText(output: TaskAssessmentOutput): string {
	if (output.decision.outcome === "abstained") return `Abstained — ${output.decision.reason}`;
	const value = output.decision.value;
	if (value.kind === "binary") return `Yes/no answer — ${value.value ? "Yes" : "No"}`;
	if (value.kind === "choice") {
		const description =
			output.descriptor.mode === "choice"
				? output.descriptor.options.find((option) => option.id === value.option_id)
						?.description
				: null;
		return `Choice — ${description ?? "Recorded option is unavailable"}`;
	}
	const direction =
		output.descriptor.mode === "score"
			? output.descriptor.direction === "higher_is_better"
				? "higher is better"
				: "lower is better"
			: "bounded score";
	return `Score — ${value.value} (${direction})`;
}

export function preservesBudgetHistory(before: TaskBudget, after: TaskBudget): boolean {
	return (
		before.max_steps === after.max_steps &&
		before.max_step_elapsed_ms === after.max_step_elapsed_ms &&
		before.max_run_elapsed_ms === after.max_run_elapsed_ms &&
		before.reserved_steps === after.reserved_steps &&
		before.charged_elapsed_ms === after.charged_elapsed_ms &&
		before.started_at_unix_ms === after.started_at_unix_ms &&
		before.deadline_unix_ms === after.deadline_unix_ms &&
		JSON.stringify(before.repetition_policy) === JSON.stringify(after.repetition_policy) &&
		after.stopped === null &&
		after.active_attempt === null &&
		!after.execution_may_continue &&
		JSON.stringify(before.equivalent_attempts) === JSON.stringify(after.equivalent_attempts)
	);
}
