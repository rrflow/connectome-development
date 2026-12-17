import { MultiSelect, Paper, Stack, Switch, Text } from "@mantine/core";
import { useEffect, useState } from "react";
import { Explained } from "~/shared/ui/Explained";
import { draftOf, principalChanges, principalDraftProblem } from "../services/changes";
import {
	type AccessPrincipal,
	type AccessRole,
	effectiveGrants,
	type RrdAccess,
} from "../services/snapshot";
import { AccessChangeBar, type AccessTarget } from "./AccessChangeBar";

interface AccessPrincipalChangeProps {
	target: AccessTarget;
	principal: AccessPrincipal;
	roles: readonly AccessRole[];
}

/** Changes the roles one principal holds and whether it may sign in. */
export function AccessPrincipalChange({ target, principal, roles }: AccessPrincipalChangeProps) {
	const [draft, setDraft] = useState(() => draftOf(principal));
	// A new principal, or a new stored revision of this one, starts from what is stored.
	// biome-ignore lint/correctness/useExhaustiveDependencies: reset on the stored revision
	useEffect(() => setDraft(draftOf(principal)), [principal.id, target.revision]);

	const changes = principalChanges(principal, draft);
	const before = effectiveGrants(principal, roles).length;
	const describe = (after: RrdAccess) => {
		const next = after.principals.find((entry) => entry.id === principal.id);
		if (!next) return `${principal.id} would no longer exist.`;
		const count = effectiveGrants(next, after.roles).length;
		const held = next.role_ids.join(", ") || "no roles";
		return `${principal.id} would hold ${held}, be allowed ${count} things (${before} today) and ${
			next.disabled ? "not be able to sign in" : "be able to sign in"
		}.`;
	};

	return (
		<Paper p="md">
			<Explained help="The engine shows what a change would leave before it stores anything, and refuses one that would leave you unable to manage access.">
				<Text fw={700}>Change {principal.id}</Text>
			</Explained>
			<Stack
				gap="sm"
				mt="sm"
			>
				<MultiSelect
					label="Roles"
					aria-label={`Roles of ${principal.id}`}
					placeholder={roles.length === 0 ? "No roles are defined" : "Choose roles"}
					data={roles.map((role) => role.id)}
					value={draft.roleIds}
					onChange={(roleIds) => setDraft({ ...draft, roleIds })}
				/>
				<Switch
					label="May sign in"
					checked={!draft.disabled}
					onChange={(event) =>
						setDraft({ ...draft, disabled: !event.currentTarget.checked })
					}
				/>
				<AccessChangeBar
					target={target}
					changes={changes}
					problem={principalDraftProblem(principal, draft)}
					describe={describe}
					onApplied={() => undefined}
				/>
			</Stack>
		</Paper>
	);
}
