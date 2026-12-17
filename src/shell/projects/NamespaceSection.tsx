import { ActionIcon, Button, Group, Stack, Text, TextInput, Tooltip } from "@mantine/core";
import { useQueryClient } from "@tanstack/react-query";
import { type PropsWithChildren, useState } from "react";
import { createNamespace, dropNamespace, NAMESPACES_QUERY_KEY } from "~/rrflow/projects/namespaces";
import { type NamespaceGroup, nameProblem } from "~/rrflow/projects/project-manager";
import { describeRrdError } from "~/rrflow/runtime";
import { iconDelete } from "~/shared/assets/icons";
import { Icon } from "~/shared/ui/icon/Icon";

/** Runs one namespace change, then reads the engine's list again. */
function useNamespaceChange() {
	const queryClient = useQueryClient();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const change = async (work: () => Promise<void>) => {
		setBusy(true);
		setError(undefined);
		try {
			await work();
			return true;
		} catch (cause) {
			setError(describeRrdError(cause));
			return false;
		} finally {
			setBusy(false);
			await queryClient.invalidateQueries({ queryKey: NAMESPACES_QUERY_KEY });
		}
	};
	return { busy, error, change };
}

const Refusal = ({ children }: PropsWithChildren) => (
	<Text
		size="sm"
		c="red"
		role="alert"
	>
		{children}
	</Text>
);

/** One namespace: its name, how many of its projects run, and the projects. */
export function NamespaceSection({
	group,
	children,
}: PropsWithChildren<{ group: NamespaceGroup }>) {
	const { busy, error, change } = useNamespaceChange();
	const { namespace, kept, rows, running } = group;
	const occupied = rows.length > 0;
	return (
		<Stack
			gap="xs"
			role="region"
			aria-label={`Namespace ${namespace}`}
			data-testid="namespace"
		>
			<Group justify="space-between">
				<Text fw={700}>{namespace}</Text>
				<Group gap="xs">
					<Text
						size="sm"
						c="dimmed"
					>
						{occupied ? `${running} of ${rows.length} running` : "Empty"}
					</Text>
					{kept && (
						<Tooltip
							label={
								occupied
									? "Move or remove its projects first"
									: "Delete this empty namespace"
							}
						>
							<ActionIcon
								variant="subtle"
								aria-label={`Delete namespace ${namespace}`}
								loading={busy}
								data-disabled={occupied || undefined}
								aria-disabled={occupied}
								onClick={() =>
									!occupied && void change(() => dropNamespace(namespace))
								}
							>
								<Icon path={iconDelete} />
							</ActionIcon>
						</Tooltip>
					)}
				</Group>
			</Group>
			{error && <Refusal>{error}</Refusal>}
			{children}
		</Stack>
	);
}

/** Creates an empty namespace. */
export function CreateNamespace({ existing }: { existing: string[] }) {
	const { busy, error, change } = useNamespaceChange();
	const [name, setName] = useState("");
	const problem = !name
		? undefined
		: existing.includes(name)
			? `Namespace ${name} already exists.`
			: nameProblem(name, "project", new Set());
	const create = async () => {
		if (await change(() => createNamespace(name))) setName("");
	};
	return (
		<Stack gap="xs">
			<Group align="start">
				<TextInput
					flex={1}
					aria-label="New namespace"
					placeholder="New namespace, such as work"
					value={name}
					error={problem}
					disabled={busy}
					spellCheck={false}
					onChange={(event) => setName(event.currentTarget.value)}
					onKeyDown={(event) => {
						if (event.key === "Enter" && name && !problem) void create();
					}}
				/>
				<Button
					variant="light"
					loading={busy}
					disabled={!name || Boolean(problem)}
					onClick={create}
				>
					Create namespace
				</Button>
			</Group>
			{error && <Refusal>{error}</Refusal>}
		</Stack>
	);
}
