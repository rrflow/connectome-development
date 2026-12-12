import { Button, Group, MultiSelect, Paper, Stack, Table, Text, TextInput } from "@mantine/core";
import { useState } from "react";
import { formatCount } from "~/shared/lib/format";
import {
	type AccessChange,
	instanceResource,
	knownActions,
	newRole,
	roleProblem,
	roleRemovalProblem,
} from "../services/changes";
import { actionText, type RrdAccess } from "../services/snapshot";
import { AccessChangeBar, type AccessTarget } from "./AccessChangeBar";

interface AccessRolesProps {
	target: AccessTarget;
	access: RrdAccess;
	/** Whether the signed-in principal may change access. */
	canChange: boolean;
}

/** The roles the engine holds, with adding one and removing one nobody uses. */
export function AccessRoles({ target, access, canChange }: AccessRolesProps) {
	const [name, setName] = useState("");
	const [inherits, setInherits] = useState<string[]>([]);
	const [actions, setActions] = useState<string[]>([]);
	const [removing, setRemoving] = useState<string | null>(null);
	const resource = instanceResource(access);

	const adding = name !== "" || inherits.length > 0 || actions.length > 0;
	const problem = adding ? roleProblem(name, inherits, actions, access.roles) : null;
	const add: AccessChange[] =
		adding && resource && problem === null
			? [{ change: "put_role", role: newRole(name, inherits, actions, resource) }]
			: [];
	const remove: AccessChange[] = removing ? [{ change: "remove_role", role_id: removing }] : [];
	const clear = () => {
		setName("");
		setInherits([]);
		setActions([]);
		setRemoving(null);
	};

	return (
		<Paper p="md">
			<Text fw={700}>Roles</Text>
			<Text
				fz="sm"
				c="slate"
				mt={4}
			>
				A role is a named set of grants. A role that inherits another also gives everything
				the other gives.
			</Text>
			{access.roles.length === 0 ? (
				<Text
					c="slate"
					mt="sm"
				>
					No roles are defined; every grant is a principal's own.
				</Text>
			) : (
				<Table
					fz="sm"
					mt="sm"
					striped
				>
					<Table.Thead>
						<Table.Tr>
							<Table.Th>Role</Table.Th>
							<Table.Th>Inherits</Table.Th>
							<Table.Th>Grants</Table.Th>
							<Table.Th>Held by</Table.Th>
							<Table.Th />
						</Table.Tr>
					</Table.Thead>
					<Table.Tbody>
						{access.roles.map((role) => {
							const blocked = roleRemovalProblem(role.id, access);
							return (
								<Table.Tr key={role.id}>
									<Table.Td>{role.id}</Table.Td>
									<Table.Td>{role.inherits.join(", ") || "nothing"}</Table.Td>
									<Table.Td>{formatCount(role.grants.length)}</Table.Td>
									<Table.Td>
										{formatCount(
											access.principals.filter((principal) =>
												principal.role_ids.includes(role.id),
											).length,
										)}
									</Table.Td>
									<Table.Td>
										{canChange && (
											<Button
												size="compact-xs"
												variant="subtle"
												color="red"
												disabled={blocked !== null}
												title={blocked ?? `Remove the role ${role.id}`}
												aria-label={`Remove role ${role.id}`}
												onClick={() => setRemoving(role.id)}
											>
												Remove
											</Button>
										)}
									</Table.Td>
								</Table.Tr>
							);
						})}
					</Table.Tbody>
				</Table>
			)}
			{removing && (
				<Stack
					gap="xs"
					mt="sm"
				>
					<Group gap="xs">
						<Text fz="sm">Remove the role {removing}.</Text>
						<Button
							size="compact-xs"
							variant="subtle"
							onClick={() => setRemoving(null)}
						>
							Keep it
						</Button>
					</Group>
					<AccessChangeBar
						target={target}
						changes={remove}
						problem={null}
						describe={(after) =>
							`${removing} would be gone, leaving ${formatCount(after.roles.length)} roles.`
						}
						onApplied={clear}
					/>
				</Stack>
			)}

			{canChange && (
				<>
					<Text
						fw={700}
						mt="lg"
					>
						Add a role
					</Text>
					{resource === null ? (
						<Text
							fz="sm"
							c="slate"
							mt={4}
						>
							The engine holds no grant on the whole instance to copy the resource
							from, so a role cannot be written here.
						</Text>
					) : (
						<Stack
							gap="sm"
							mt="xs"
						>
							<TextInput
								label="Role name"
								placeholder="auditor"
								value={name}
								onChange={(event) => setName(event.currentTarget.value)}
							/>
							<MultiSelect
								label="Allows, on the whole instance"
								aria-label="Actions the role allows"
								placeholder="Choose actions"
								searchable
								data={knownActions(access).map((action) => ({
									value: action,
									label: actionText(action),
								}))}
								value={actions}
								onChange={setActions}
							/>
							<MultiSelect
								label="Also gives everything these roles give"
								aria-label="Roles the role inherits"
								placeholder={
									access.roles.length === 0
										? "No roles to inherit"
										: "Choose roles"
								}
								data={access.roles.map((role) => role.id)}
								value={inherits}
								onChange={setInherits}
							/>
							<AccessChangeBar
								target={target}
								changes={add}
								problem={problem}
								describe={(after) =>
									`The role ${name} would exist, allowing ${formatCount(actions.length)} actions; ${formatCount(after.roles.length)} roles in all.`
								}
								onApplied={clear}
							/>
						</Stack>
					)}
				</>
			)}
		</Paper>
	);
}
