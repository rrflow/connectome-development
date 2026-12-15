import { Autocomplete, Button, Group, Stack, Switch, Text, TextInput } from "@mantine/core";
import { useState } from "react";
import { nameProblem, type ProjectRow, splitName } from "~/rrflow/project-manager";

/** Where a project is kept, and whether it shares the engine. */
export interface Placement {
	servedAs?: string;
	ownEngine?: boolean;
}

/**
 * Moves a stopped project to another namespace or name, or gives it an engine
 * of its own. Only where its engine keeps it changes: its folder, its storage
 * and its data stay as they are.
 */
export function ProjectPlacement(props: {
	row: ProjectRow;
	/** Every listed project, for the names that are taken. */
	listed: ProjectRow[];
	busy: boolean;
	onPlace: (placement: Placement) => void;
}) {
	const { row, listed, busy, onPlace } = props;
	const kept = splitName(row.servedAs);
	const [namespace, setNamespace] = useState(kept.namespace);
	const [name, setName] = useState(kept.name);
	const [ownEngine, setOwnEngine] = useState(Boolean(row.ownEngine));
	const others = new Set(
		listed.filter((other) => other.project !== row.project).map((other) => other.servedAs),
	);
	const problem = nameProblem(namespace, name, others);
	const changed =
		namespace !== kept.namespace || name !== kept.name || ownEngine !== Boolean(row.ownEngine);
	return (
		<Stack
			gap="xs"
			mt="sm"
		>
			<Group grow>
				<Autocomplete
					label="Namespace"
					description="Type a new one to create it."
					data={[
						...new Set(listed.map((other) => splitName(other.servedAs).namespace)),
					].sort()}
					value={namespace}
					disabled={busy}
					onChange={setNamespace}
				/>
				<TextInput
					label="Name in the namespace"
					description="How its engine serves it."
					value={name}
					disabled={busy}
					onChange={(event) => setName(event.currentTarget.value)}
				/>
			</Group>
			<Switch
				label="Run in an engine of its own"
				description="A separate process and port, so its load and its restarts touch no other project."
				checked={ownEngine}
				disabled={busy}
				onChange={(event) => setOwnEngine(event.currentTarget.checked)}
			/>
			{problem && (
				<Text
					size="sm"
					c="red"
					role="alert"
				>
					{problem}
				</Text>
			)}
			<Group>
				<Button
					variant="light"
					loading={busy}
					disabled={Boolean(problem) || !changed}
					onClick={() => onPlace({ servedAs: `${namespace}::${name}`, ownEngine })}
				>
					Save placement
				</Button>
			</Group>
		</Stack>
	);
}
