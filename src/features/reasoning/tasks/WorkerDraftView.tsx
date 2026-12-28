import { Code, Paper, Stack, Text, Title } from "@mantine/core";
import type { WorkerDraft } from "~/rrflow/tasks";

/** One worker draft as the engine retained it, with what identifies it. */
export function WorkerDraftView({ worker }: { worker: WorkerDraft }) {
	return (
		<Paper
			withBorder
			p="sm"
		>
			<Stack gap="xs">
				<Title order={5}>Worker draft</Title>
				<Text>
					Retained by RRFlow for review. This does not mark the task complete or authorize
					training.
				</Text>
				<Text>
					Binding: {worker.binding_id} · Observed service: {worker.service_id}
				</Text>
				<Code
					block
					style={{ maxHeight: 420, overflow: "auto", whiteSpace: "pre-wrap" }}
				>
					{worker.content}
				</Code>
				<Code
					block
				>{`Attempt: ${worker.attempt_id}\nSelection: ${worker.selection_attempt_id}\nContent: ${worker.content_sha256}\nResponse: ${worker.response_sha256}`}</Code>
				{worker.source && (
					<>
						<Text size="sm">
							Source provenance reports engine capture and completion validation. The
							policy digest is historical snapshot metadata, not current path
							authorization.
						</Text>
						<Code block>{JSON.stringify(worker.source, null, 2)}</Code>
					</>
				)}
			</Stack>
		</Paper>
	);
}
