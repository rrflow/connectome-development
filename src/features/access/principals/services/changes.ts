/**
 * Changes to who may do what, as the engine's `access-preview` and
 * `access-apply` operations take them, and the pure rules the screen checks
 * before it asks. The engine checks every one of them again.
 */
import type { RequestPayload } from "@rrflow/rrd-client";
import type { AccessGrant, AccessPrincipal, AccessRole, RrdAccess } from "./snapshot.ts";

export type AccessChangeRequest = RequestPayload<"access-apply">;
export type AccessChange = AccessChangeRequest["changes"][number];

/** What a person has chosen for one principal. */
export interface PrincipalDraft {
	roleIds: string[];
	disabled: boolean;
}

export const draftOf = (principal: AccessPrincipal): PrincipalDraft => ({
	roleIds: [...principal.role_ids].sort(),
	disabled: principal.disabled,
});

/** The changes that turn a principal into its draft; none when they agree. */
export function principalChanges(
	principal: AccessPrincipal,
	draft: PrincipalDraft,
): AccessChange[] {
	const changes: AccessChange[] = [];
	const wanted = [...draft.roleIds].sort();
	if (wanted.join("\n") !== [...principal.role_ids].sort().join("\n")) {
		changes.push({
			change: "set_principal_roles",
			principal_id: principal.id,
			role_ids: wanted,
		});
	}
	if (draft.disabled !== principal.disabled) {
		changes.push({
			change: "set_principal_disabled",
			principal_id: principal.id,
			disabled: draft.disabled,
		});
	}
	return changes;
}

/** Why a principal's draft cannot be asked for, or null. */
export function principalDraftProblem(
	principal: AccessPrincipal,
	draft: PrincipalDraft,
): string | null {
	if (draft.roleIds.length === 0 && principal.grants.length === 0) {
		return "It has no grants of its own, so it must keep at least one role.";
	}
	return null;
}

const ROLE_ID = /^[a-z0-9][a-z0-9._-]*$/;

/** Why a new role's name cannot be used, or null. The engine's identifier rule. */
export function roleIdError(id: string, roles: readonly AccessRole[]): string | null {
	if (!id) return "Give the role a name.";
	if (id.length > 128 || !ROLE_ID.test(id)) {
		return "Use lowercase letters, digits, dots, dashes and underscores, starting with a letter or digit.";
	}
	if (roles.some((role) => role.id === id)) return "A role already has that name.";
	return null;
}

/** Why a role cannot be removed, or null. */
export function roleRemovalProblem(roleId: string, access: RrdAccess): string | null {
	const holders = access.principals.filter((principal) => principal.role_ids.includes(roleId));
	if (holders.length > 0) return `Held by ${holders.map((holder) => holder.id).join(", ")}.`;
	const heirs = access.roles.filter((role) => role.inherits.includes(roleId));
	if (heirs.length > 0) return `Inherited by ${heirs.map((heir) => heir.id).join(", ")}.`;
	return null;
}

/** Every grant the engine's own principals and roles hold. */
const everyGrant = (access: RrdAccess): AccessGrant[] => [
	...access.principals.flatMap((principal) => principal.grants),
	...access.roles.flatMap((role) => role.grants),
];

/**
 * The instance every grant here is made on: the shortest resource the engine's
 * own grants name. Null when the engine holds no grant to copy it from.
 */
export function instanceResource(access: RrdAccess): AccessGrant["resource_prefix"] | null {
	const prefixes = everyGrant(access)
		.map((grant) => grant.resource_prefix)
		.filter((prefix) => prefix.segments.length === 1 && prefix.segments[0].kind === "instance");
	return prefixes[0] ?? null;
}

/** The actions the engine's own grants name, in order: what a role may be given. */
export function knownActions(access: RrdAccess): string[] {
	return [...new Set(everyGrant(access).map((grant) => grant.action))].sort();
}

/** A new role that allows each action on the whole instance. */
export function newRole(
	id: string,
	inherits: readonly string[],
	actions: readonly string[],
	resource: AccessGrant["resource_prefix"],
): AccessRole {
	return {
		id,
		inherits: [...inherits].sort(),
		grants: [...actions].sort().map((action) => ({
			action: action as AccessGrant["action"],
			resource_prefix: resource,
		})),
	};
}

/** Why a new role cannot be asked for, or null. */
export function roleProblem(
	id: string,
	inherits: readonly string[],
	actions: readonly string[],
	roles: readonly AccessRole[],
): string | null {
	return (
		roleIdError(id, roles) ??
		(inherits.length === 0 && actions.length === 0
			? "Choose at least one action or one role to inherit."
			: null)
	);
}

export type PrincipalKind = AccessPrincipal["kind"];
export const PRINCIPAL_KINDS: { value: PrincipalKind; label: string }[] = [
	{ value: "user", label: "User: a person" },
	{ value: "service", label: "Service: a program" },
	{ value: "node", label: "Node: another engine" },
];

/** Why a new principal cannot be asked for, or null. */
export function principalProblem(
	id: string,
	roleIds: readonly string[],
	actions: readonly string[],
	access: RrdAccess,
): string | null {
	if (!id) return "Give the principal a name.";
	if (id.length > 128 || !ROLE_ID.test(id)) {
		return "Use lowercase letters, digits, dots, dashes and underscores, starting with a letter or digit.";
	}
	if (access.principals.some((principal) => principal.id === id)) {
		return "A principal already has that name.";
	}
	if (roleIds.length === 0 && actions.length === 0) {
		return "Choose at least one role or one action, or it could do nothing.";
	}
	return null;
}

/** The change that adds a principal allowed each action on the whole instance. */
export function addPrincipal(
	id: string,
	kind: PrincipalKind,
	roleIds: readonly string[],
	actions: readonly string[],
	resource: AccessGrant["resource_prefix"],
): AccessChange {
	return {
		change: "add_principal",
		principal: {
			id,
			kind,
			role_ids: [...roleIds].sort(),
			grants: [...actions].sort().map((action) => ({
				action: action as AccessGrant["action"],
				resource_prefix: resource,
			})),
		},
	};
}

/** Why a principal cannot be removed here, or null. The engine checks again. */
export function principalRemovalProblem(principalId: string, access: RrdAccess): string | null {
	const bound = access.bindings.filter((binding) => binding.principal_id === principalId);
	return bound.length > 0
		? `Still signed in to from outside as ${bound.map((binding) => binding.subject).join(", ")}.`
		: null;
}

/** The engine's rule for a password a person chooses: 12 to 1024 bytes. */
const MIN_PASSWORD_BYTES = 12;
const MAX_PASSWORD_BYTES = 1024;

/** Why a new password cannot be asked for, or null. Nothing typed is no problem yet. */
export function passwordProblem(password: string, repeated: string): string | null {
	if (password === "" && repeated === "") return null;
	const bytes = new TextEncoder().encode(password).length;
	if (bytes < MIN_PASSWORD_BYTES) return "Use at least 12 characters.";
	if (bytes > MAX_PASSWORD_BYTES) return "Use at most 1024 bytes.";
	if (password !== repeated) return "The two passwords are not the same.";
	return null;
}
