import { Alert, Button, Group, Modal, Stack, Text, TextInput } from "@mantine/core";
import type { ParameterDraft } from "../services/parameters";

/** A name being typed for a new parameter, or for a copy of `from`. */
export interface Naming {
	name: string;
	from: ParameterDraft | null;
}

/** Names a new parameter or a copy. `naming` is null while the dialog is closed. */
export function NameDialog(props: {
	naming: Naming | null;
	error: string | undefined;
	onChange: (naming: Naming | null) => void;
	onCreate: (naming: Naming) => void;
}) {
	const { naming, error, onChange, onCreate } = props;
	return (
		<Modal
			opened={naming !== null}
			onClose={() => onChange(null)}
			title={naming?.from ? "Duplicate parameter" : "New parameter"}
		>
			<Stack>
				<TextInput
					label="Name"
					placeholder="tax_rate"
					data-autofocus
					value={naming?.name ?? ""}
					error={error}
					onChange={(event) =>
						naming && onChange({ ...naming, name: event.currentTarget.value })
					}
				/>
				<Button
					disabled={!naming?.name || Boolean(error)}
					onClick={() => naming && onCreate(naming)}
				>
					Create
				</Button>
			</Stack>
		</Modal>
	);
}

/** Asks before a parameter is removed. `name` is null while the dialog is closed. */
export function RemoveDialog(props: {
	name: string | null;
	error: string | undefined;
	pending: boolean;
	onKeep: () => void;
	onRemove: (name: string) => void;
}) {
	const { name, error, pending, onKeep, onRemove } = props;
	return (
		<Modal
			opened={name !== null}
			onClose={onKeep}
			title="Remove parameter"
		>
			<Stack>
				<Text>
					Remove ${name}? A query that reads it and sends no value of its own will be
					refused.
				</Text>
				{error ? (
					<Alert
						color="red"
						title="The engine refused this"
					>
						{error}
					</Alert>
				) : null}
				<Group justify="flex-end">
					<Button
						variant="default"
						onClick={onKeep}
					>
						Keep it
					</Button>
					<Button
						color="red"
						loading={pending}
						onClick={() => name && onRemove(name)}
					>
						Remove
					</Button>
				</Group>
			</Stack>
		</Modal>
	);
}
