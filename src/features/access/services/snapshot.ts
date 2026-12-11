/**
 * The engine's access snapshot and how a person reads it: whether a principal
 * can sign in, what a role stands for and everything a principal may do.
 *
 * The types are the pinned engine's own. The engine returns no credential and
 * no signing key, so nothing here could be used to sign in.
 */
import type { SuccessPayload } from "@rrflow/rrd-client";

export type RrdAccess = SuccessPayload<"access-read">;
export type AccessPrincipal = RrdAccess["principals"][number];
export type AccessRole = RrdAccess["roles"][number];
export type AccessGrant = AccessPrincipal["grants"][number];
type AccessPredicate = NonNullable<NonNullable<AccessGrant["data_policy"]>["rows"]>[number];

/** A time this far ahead is how the engine writes "no end date". */
const NO_END_UNIX_MS = 8_640_000_000_000_000;

export type PrincipalState = "active" | "disabled" | "not_yet" | "expired";

/** Whether a principal can sign in at `now`, in the order the engine checks. */
export function principalState(principal: AccessPrincipal, now: number): PrincipalState {
	if (principal.disabled) return "disabled";
	if (now < principal.not_before_unix_ms) return "not_yet";
	if (now >= principal.expires_at_unix_ms) return "expired";
	return "active";
}

export const hasNoEnd = (unixMs: number) => unixMs >= NO_END_UNIX_MS;

/** A resource prefix as a person reads it: `instance default / table person`. */
export function resourceText(resource: AccessGrant["resource_prefix"]): string {
	return resource.segments.map((segment) => `${segment.kind} ${segment.id}`).join(" / ");
}

export const actionText = (action: string) => action.replaceAll("_", " ");

/** Every role a role stands for: itself, then what it inherits, nearest first. */
export function rolesReached(roles: readonly AccessRole[], start: readonly string[]): string[] {
	const byId = new Map(roles.map((role) => [role.id, role]));
	const reached: string[] = [];
	const queue = [...start];
	while (queue.length > 0) {
		const id = queue.shift() as string;
		if (reached.includes(id)) continue;
		reached.push(id);
		queue.push(...(byId.get(id)?.inherits ?? []));
	}
	return reached;
}

export interface EffectiveGrant {
	grant: AccessGrant;
	/** The role the grant comes from, or null when it is the principal's own. */
	through: string | null;
}

/** Everything a principal may do: its own grants, then each role's in turn. */
export function effectiveGrants(
	principal: AccessPrincipal,
	roles: readonly AccessRole[],
): EffectiveGrant[] {
	const byId = new Map(roles.map((role) => [role.id, role]));
	const own = principal.grants.map((grant) => ({ grant, through: null as string | null }));
	const inherited = rolesReached(roles, principal.role_ids).flatMap((id) =>
		(byId.get(id)?.grants ?? []).map((grant) => ({ grant, through: id as string | null })),
	);
	return [...own, ...inherited];
}

/** What a grant narrows a read to, in words, or null when it narrows nothing. */
export function policyText(grant: AccessGrant): string | null {
	const policy = grant.data_policy;
	if (!policy) return null;
	const parts: string[] = [];
	const equals = (predicate: AccessPredicate) =>
		`${predicate.field} = ${JSON.stringify("value" in predicate.value ? predicate.value.value : null)}`;
	if (policy.tenant) parts.push(`tenant ${equals(policy.tenant)}`);
	for (const row of policy.rows ?? []) parts.push(`rows where ${equals(row)}`);
	if (policy.allowed_fields) parts.push(`fields ${[...policy.allowed_fields].join(", ")}`);
	return parts.join("; ");
}

/** Principals whose name, kind or a role contains the search text. */
export function matchingPrincipals(
	principals: readonly AccessPrincipal[],
	search: string,
): AccessPrincipal[] {
	const wanted = search.trim().toLowerCase();
	if (!wanted) return [...principals];
	return principals.filter((principal) =>
		[principal.id, principal.kind, ...principal.role_ids].some((text) =>
			text.toLowerCase().includes(wanted),
		),
	);
}
