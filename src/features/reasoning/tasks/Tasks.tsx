import { Alert, Button, Group, Paper, Stack, Textarea, TextInput, Title } from "@mantine/core";
import { useState } from "react";
import type { RrdSessionClient } from "~/rrflow/session";
import { readTaskRecovery, type TaskRecovery, type TaskSummary } from "~/rrflow/tasks";
import { Explained } from "~/ui/Explained";

import { message } from "./detail/task-rules";

import { TaskDetail } from "./TaskDetailView";

export function TasksPanel({
	client,
	instance,
	connected,
}: {
	client: RrdSessionClient;
	instance: string;
	connected: boolean;
}) {
	const recoveryKey = `rrd-task-recovery:${client.profile}:${instance}`;
	const assessmentRecoveryKey = `${recoveryKey}:assessment`;
	const [tasks, setTasks] = useState<TaskSummary[]>([]);
	const [selected, setSelected] = useState<TaskSummary | null>(null);
	const [page, setPage] = useState({ cursor: "0", next: "0", more: false });
	const [title, setTitle] = useState("");
	const [goal, setGoal] = useState("");
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);
	const [openUncertain, setOpenUncertain] = useState(false);
	const [assessmentRecovery, setAssessmentRecovery] = useState<TaskRecovery | null>(() => {
		try {
			return readTaskRecovery(assessmentRecoveryKey);
		} catch {
			return null;
		}
	});
	async function load(cursor = "0") {
		setBusy(true);
		setError("");
		try {
			const result = await client.task({ action: "list", after_cursor: cursor });
			if (result.kind !== "page") throw new Error("Unexpected task page response");
			setTasks(result.tasks);
			setPage({ cursor, next: result.next_cursor, more: result.truncated });
			setOpenUncertain(false);
		} catch (e) {
			setError(message(e));
		} finally {
			setBusy(false);
		}
	}
	async function open() {
		setBusy(true);
		setError("");
		try {
			const result = await client.task({ action: "open", title, goal });
			if (result.kind !== "task") throw new Error("Unexpected task creation response");
			setSelected(result.task);
			setTitle("");
			setGoal("");
		} catch (e) {
			setOpenUncertain(true);
			setError(
				`${message(e)}. Refresh tasks before opening again; the engine may have accepted the request.`,
			);
		} finally {
			setBusy(false);
		}
	}
	async function recover() {
		setError("");
		setBusy(true);
		try {
			const saved =
				readTaskRecovery(recoveryKey) ?? readTaskRecovery(`${recoveryKey}:assessment`);
			if (!saved) throw new Error("No last-attempt coordinates are saved for this project");
			const result = await client.task({ action: "read", task_id: saved.task_id });
			if (result.kind !== "task") throw new Error("Unexpected task readback");
			setSelected(result.task);
		} catch (e) {
			setError(message(e));
		} finally {
			setBusy(false);
		}
	}
	async function recoverAssessmentTask() {
		if (!assessmentRecovery) return;
		setError("");
		setBusy(true);
		try {
			const result = await client.task({
				action: "read",
				task_id: assessmentRecovery.task_id,
			});
			if (result.kind !== "task") throw new Error("Unexpected assessment task readback");
			setSelected(result.task);
		} catch (e) {
			setError(message(e));
		} finally {
			setBusy(false);
		}
	}
	if (!connected)
		return (
			<Alert title="Tasks require a native session">
				Connect to this project's installed engine using the desktop session above.
			</Alert>
		);
	return (
		<Stack>
			<Explained help="Record real work, review a controller's proposed handoff, then explicitly request a draft from the selected worker. Each call uses the engine's task budget.">
				<Title order={3}>Tasks and model handoffs</Title>
			</Explained>
			{error && (
				<Alert
					color="red"
					title="Task operation failed"
				>
					{error}
				</Alert>
			)}
			<Group>
				<Button
					disabled={busy}
					onClick={() => void load()}
				>
					Read tasks
				</Button>
				<Button
					variant="light"
					disabled={busy}
					onClick={() => void recover()}
				>
					Recover last attempt
				</Button>
				{assessmentRecovery && selected?.id !== assessmentRecovery.task_id && (
					<Button
						variant="light"
						disabled={busy}
						onClick={() => void recoverAssessmentTask()}
					>
						Open saved assessment task
					</Button>
				)}
				{page.more && (
					<Button
						disabled={busy}
						onClick={() => void load(page.next)}
					>
						Next task page
					</Button>
				)}
			</Group>
			{tasks.map((task) => (
				<Button
					key={task.id}
					variant={selected?.id === task.id ? "light" : "subtle"}
					onClick={() => setSelected(task)}
				>
					{task.title} · {task.status}
				</Button>
			))}
			<Paper
				withBorder
				p="md"
			>
				<Stack>
					<Title order={4}>Open a task</Title>
					<TextInput
						label="Task title"
						value={title}
						onChange={(e) => setTitle(e.currentTarget.value)}
						maxLength={256}
					/>
					<Textarea
						label="Goal, acceptance criteria and limits"
						value={goal}
						onChange={(e) => setGoal(e.currentTarget.value)}
						minRows={3}
						maxLength={4096}
					/>
					<Button
						disabled={busy || openUncertain || !title.trim() || !goal.trim()}
						onClick={() => void open()}
					>
						Record task in RRFlow
					</Button>
				</Stack>
			</Paper>
			{selected && (
				<TaskDetail
					key={`${client.profile}:${instance}:${selected.id}`}
					task={selected}
					client={client}
					instance={instance}
					recoveryKey={recoveryKey}
					assessmentRecovery={assessmentRecovery}
					onAssessmentRecoveryChange={setAssessmentRecovery}
				/>
			)}
		</Stack>
	);
}
