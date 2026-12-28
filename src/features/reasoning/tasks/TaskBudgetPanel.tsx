import { Alert, Button, Code, Group, Text, TextInput } from "@mantine/core";
import type { TaskBudget } from "~/rrflow/tasks";

/** The three limits a person types before a task has a budget, as typed. */
export interface BudgetLimits {
	steps: string;
	stepMs: string;
	runMs: string;
}

export interface TaskBudgetPanelProps {
	budget: TaskBudget | null;
	/** Whether the engine's budget has been read; limits are not set before it has. */
	budgetRead: boolean;
	limits: BudgetLimits;
	onLimits: (limits: BudgetLimits) => void;
	/** Another request to the engine is under way. */
	engaged: boolean;
	onConfigure: () => void;
}

/** A task's budget as the engine holds it, or the limits to give it one. */
export function TaskBudgetPanel({
	budget,
	budgetRead,
	limits,
	onLimits,
	engaged,
	onConfigure,
}: TaskBudgetPanelProps) {
	const { steps, stepMs, runMs } = limits;
	return budget ? (
		<>
			<Text>
				{budget.reserved_steps} / {budget.max_steps} steps reserved ·{" "}
				{budget.charged_elapsed_ms} ms charged · {budget.stopped ?? "No persisted stop"}
			</Text>
			{budget.active_attempt && <Text>Active attempt: {budget.active_attempt}</Text>}
			<Text size="sm">
				Original deadline: {new Date(Number(budget.deadline_unix_ms)).toLocaleString()}
			</Text>
			{budget.execution_may_continue && (
				<Alert color="orange">
					Remote execution may continue. Stop prevents acceptance; it does not prove GPU
					work ended.
				</Alert>
			)}
			{(budget.repetition_policy || Object.keys(budget.equivalent_attempts).length > 0) && (
				<details>
					<summary>Repeated-work history</summary>
					<Text size="sm">
						Equivalent-work limit:{" "}
						{budget.repetition_policy?.max_equivalent_attempts ?? "not configured"}
					</Text>
					<Code block>{JSON.stringify(budget.equivalent_attempts, null, 2)}</Code>
				</details>
			)}
		</>
	) : (
		<>
			<Text>
				{budgetRead
					? "No task budget is configured."
					: "Read the engine budget before configuring limits."}
			</Text>
			<Group grow>
				<TextInput
					label="Maximum steps"
					value={steps}
					onChange={(e) => onLimits({ ...limits, steps: e.currentTarget.value })}
				/>
				<TextInput
					label="Maximum step time (ms)"
					value={stepMs}
					onChange={(e) => onLimits({ ...limits, stepMs: e.currentTarget.value })}
				/>
				<TextInput
					label="Maximum run time (ms)"
					value={runMs}
					onChange={(e) => onLimits({ ...limits, runMs: e.currentTarget.value })}
				/>
			</Group>
			<Button
				disabled={!budgetRead || engaged || !steps || !stepMs || !runMs}
				onClick={onConfigure}
			>
				Configure task budget
			</Button>
		</>
	);
}
