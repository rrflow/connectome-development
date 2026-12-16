import { MultiSelect, Paper, Select, Stack, Text, TextInput } from "@mantine/core";
import { useState } from "react";
import {
	type AccessChange,
	addPrincipal,
	instanceResource,
	knownActions,
	PRINCIPAL_KINDS,
	type PrincipalKind,
	principalProblem,
} from "../services/changes";
import { actionText, type RrdAccess } from "../services/snapshot";
import { AccessChangeBar, type AccessTarget } from "./AccessChangeBar";
import { AccessIssuedKey, type IssuedKey } from "./AccessIssuedKey";

interface AccessPrincipalAddProps {
	target: AccessTarget;
	access: RrdAccess;
}

/** Adds a principal. The engine makes its key and shows it once. */
export function AccessPrincipalAdd({ target, access }: AccessPrincipalAddProps) {
	const [name, setName] = useState("");
	const [kind, setKind] = useState<PrincipalKind>("user");
	const [roleIds, setRoleIds] = useState<string[]>([]);
	const [actions, setActions] = useState<string[]>([]);
	const [issued, setIssued] = useState<IssuedKey | null>(null);
	const resource = instanceResource(access);

	const started = name !== "" || roleIds.length > 0 || actions.length > 0;
	const problem = started ? principalProblem(name, roleIds, actions, access) : null;
	const changes: AccessChange[] =
		started && resource && problem === null
			? [addPrincipal(name, kind, roleIds, actions, resource)]
			: [];

	return (
		<Paper p="md">
			<Text fw={700}>Add a principal</Text>
			<Text
				fz="sm"
				c="slate"
				mt={4}
			>
				The engine makes the key and shows it once, here, when the principal is stored.
			</Text>
			{resource === null ? (
				<Text
					fz="sm"
					c="slate"
					mt="xs"
				>
					The engine holds no grant on the whole instance to copy the resource from, so a
					principal cannot be written here.
				</Text>
			) : (
				<Stack
					gap="sm"
					mt="sm"
				>
					{issued && (
						<AccessIssuedKey
							issued={issued}
							onDone={() => setIssued(null)}
						/>
					)}
					<TextInput
						label="Principal name"
						placeholder="ada"
						value={name}
						onChange={(event) => setName(event.currentTarget.value)}
					/>
					<Select
						label="Kind"
						aria-label="Kind of principal"
						allowDeselect={false}
						data={PRINCIPAL_KINDS}
						value={kind}
						onChange={(value) => setKind((value ?? "user") as PrincipalKind)}
					/>
					<MultiSelect
						label="Roles"
						aria-label="Roles of the new principal"
						placeholder={
							access.roles.length === 0 ? "No roles are defined" : "Choose roles"
						}
						searchable
						data={access.roles.map((role) => role.id)}
						value={roleIds}
						onChange={setRoleIds}
					/>
					<MultiSelect
						label="Also allowed, on the whole instance"
						aria-label="Actions the new principal is allowed"
						placeholder="Choose actions"
						searchable
						data={knownActions(access).map((action) => ({
							value: action,
							label: actionText(action),
						}))}
						value={actions}
						onChange={setActions}
					/>
					<AccessChangeBar
						target={target}
						changes={changes}
						problem={problem}
						describe={(after) =>
							`${name} would be added as a ${kind} and could sign in at once; ${after.principals.length} principals in all. Its key is shown when you apply.`
						}
						onApplied={(result) => {
							setIssued(result.issued?.[0] ?? null);
							setName("");
							setRoleIds([]);
							setActions([]);
						}}
					/>
				</Stack>
			)}
		</Paper>
	);
}
