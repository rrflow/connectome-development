import { Alert, Button, Group, Modal, Stack, Text, TextInput } from "@mantine/core";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { dropStatement, programText } from "~/rrflow/client/schema-program";
import { describeRrdError } from "~/rrflow/runtime";
import type { RrdQueryProgramResult, RrdSessionClient } from "~/rrflow/session";

/**
 * Drops one table with an rrflowQL `DROP TABLE` program after the operator
 * types its name. The engine refuses while the table holds live rows; the
 * refusal is shown and nothing changes.
 */
export function DropTableModal({
	client,
	table,
	onClose,
	onDropped,
}: {
	client: RrdSessionClient;
	/** The table to drop; `null` closes the modal. */
	table: string | null;
	onClose: () => void;
	onDropped: (result: RrdQueryProgramResult) => void;
}) {
	const [confirm, setConfirm] = useState("");
	const drop = useMutation({
		mutationFn: (name: string) =>
			client.queryProgram(programText([dropStatement(name)], "COMMIT")),
		onSuccess: (result) => {
			if (result.state !== "committed") return;
			setConfirm("");
			onDropped(result);
		},
	});
	const close = () => {
		setConfirm("");
		drop.reset();
		onClose();
	};
	const unfinished = drop.data && drop.data.state !== "committed" ? drop.data.state : null;
	return (
		<Modal
			opened={table !== null}
			onClose={close}
			title={`Drop table ${table ?? ""}`}
		>
			<Stack>
				<Text size="sm">
					The engine refuses to drop a table that still holds live rows. A relation that
					names this table keeps naming it.
				</Text>
				<TextInput
					label="Type the table name to drop it"
					value={confirm}
					onChange={(event) => setConfirm(event.currentTarget.value)}
				/>
				{drop.isError && (
					<Alert color="red">Nothing changed. {describeRrdError(drop.error)}</Alert>
				)}
				{unfinished && (
					<Alert color="red">
						Nothing changed. The engine left the program {unfinished}, not committed.
					</Alert>
				)}
				<Group justify="flex-end">
					<Button
						color="red"
						disabled={!table || confirm !== table}
						loading={drop.isPending}
						onClick={() => table && drop.mutate(table)}
					>
						Drop table
					</Button>
				</Group>
			</Stack>
		</Modal>
	);
}
