import { Alert, Button, Group, Modal, Stack, Text, TextInput } from "@mantine/core";

/** Names a new function. `name` is null while the dialog is closed. */
export function NameDialog(props: {
	name: string | null;
	error: string | undefined;
	onName: (name: string | null) => void;
	onCreate: (name: string) => void;
}) {
	const { name, error, onName, onCreate } = props;
	return (
		<Modal
			opened={name !== null}
			onClose={() => onName(null)}
			title="New function"
		>
			<Stack>
				<TextInput
					label="Name"
					placeholder="double-score"
					data-autofocus
					value={name ?? ""}
					error={error}
					onChange={(event) => onName(event.currentTarget.value)}
				/>
				<Button
					disabled={!name || Boolean(error)}
					onClick={() => name && onCreate(name)}
				>
					Create
				</Button>
			</Stack>
		</Modal>
	);
}

/** Asks before a function is removed. `id` is null while the dialog is closed. */
export function RemoveDialog(props: {
	id: string | null;
	error: string | undefined;
	pending: boolean;
	onClose: () => void;
	onRemove: (id: string) => void;
}) {
	const { id, error, pending, onClose, onRemove } = props;
	return (
		<Modal
			opened={id !== null}
			onClose={onClose}
			title={`Remove ${id ?? "this function"}?`}
		>
			<Stack>
				<Text fz="sm">
					The engine drops the function and its source in the next catalogue revision.
					Receipts of runs already made are kept.
				</Text>
				{error && <Alert color="red">{error}</Alert>}
				<Group justify="flex-end">
					<Button
						variant="default"
						onClick={onClose}
					>
						Keep it
					</Button>
					<Button
						color="red"
						loading={pending}
						onClick={() => id && onRemove(id)}
					>
						Remove
					</Button>
				</Group>
			</Stack>
		</Modal>
	);
}
