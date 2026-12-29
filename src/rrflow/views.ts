import type { OperationId, SuccessPayload } from "@rrflow/rrd-client";

/**
 * What each project view needs from the engine that serves it (sprint 009,
 * step F4b, decisions 18 and 19).
 *
 * The views themselves are route files: a view exists when its file exists, and
 * its area is its folder. This registry adds only what a route file cannot say,
 * the operations the view calls and the capabilities it shows, keyed by the
 * view's path under the project (`knowledge/vectors`). `check-view-registry`
 * holds every key to a real route, every operation to the pinned SDK and the
 * pinned engine's catalogue, and every capability to the pinned engine's
 * declared set. A view with no entry here is not gated.
 *
 * Nothing here makes a view available by itself: a view is ready only when the
 * engine serves every operation it calls and does not mark a capability it
 * shows unavailable.
 */
export interface ViewNeeds {
	/** Every operation the view calls to show itself. */
	operations: readonly OperationId[];
	/**
	 * The operations the view calls only to change something. A session that
	 * may not call them still opens the view, which then reads without changing.
	 */
	changes?: readonly OperationId[];
	/** The engine capabilities whose state the view depends on. */
	capabilities: readonly string[];
}

export const VIEW_NEEDS: Readonly<Record<string, ViewNeeds>> = {
	"access/principals": {
		operations: ["access-read"],
		changes: ["access-preview", "access-apply"],
		capabilities: [],
	},
	"query/functions": {
		operations: ["function-catalogue-read", "function-runtime-read"],
		changes: ["function-catalogue-replace", "function-lineage-read", "function-execute"],
		capabilities: [],
	},
	"query/parameters": {
		operations: ["query-execute"],
		changes: ["query-transaction-execute"],
		capabilities: [],
	},
	overview: {
		operations: ["capabilities-read", "diagnostics-read", "vector-collection-list"],
		capabilities: [],
	},
	"knowledge/models": {
		operations: ["data-schema-read", "query-execute"],
		capabilities: ["exact-rrflowql-query"],
	},
	"knowledge/records": {
		operations: ["diagnostics-read", "query-execute"],
		capabilities: ["exact-rrflowql-query"],
	},
	"knowledge/vectors": {
		operations: [
			"vector-collection-list",
			"vector-point-scroll",
			"vector-point-retrieve",
			"vector-search",
		],
		capabilities: ["vector-search"],
	},
	"knowledge/paths": {
		operations: ["knowledge-tree-list", "knowledge-tree-replace"],
		capabilities: ["knowledge-tree-catalogue"],
	},
	"engine/storage": { operations: ["diagnostics-read"], capabilities: [] },
	"system/api": { operations: ["endpoint-catalogue"], capabilities: ["endpoint-catalogue"] },
	"activity/stream": {
		operations: ["changefeed-read", "changefeed-follow"],
		capabilities: ["changefeed-follow"],
	},
	"activity/audit": { operations: ["audit-read"], capabilities: [] },
	"developer/features": {
		operations: ["developer-feature-list"],
		changes: ["developer-feature-set"],
		capabilities: [],
	},
	"developer/branches": {
		operations: ["developer-feature-list", "project-branches-read"],
		capabilities: [],
	},
	"developer/measurements": { operations: ["metrics-read"], capabilities: [] },
	"reasoning/flights": { operations: ["flight-list", "flight-read"], capabilities: [] },
	"reasoning/tasks": { operations: ["task-list", "task-read"], capabilities: [] },
};

/** One engine capability as an instance declares it. */
export interface CapabilityState {
	name: string;
	status: "available" | "experimental" | "unavailable";
	limitation?: string;
}

/** What a reachable instance offers: its catalogue's operations and its capabilities. */
export interface InstanceOffer {
	operations: ReadonlySet<string>;
	capabilities: readonly CapabilityState[];
}

export type ViewState =
	/** The view has no entry, or everything it needs is served. Experimental capabilities are named. */
	| { kind: "ready"; experimental: CapabilityState[] }
	/** The instance does not serve some of the view's operations. */
	| { kind: "unserved"; operations: OperationId[] }
	/** A capability the view needs is unavailable or not declared. */
	| { kind: "unavailable"; capabilities: CapabilityState[] }
	/** The signed-in principal lacks a permission the view needs to show itself. */
	| { kind: "not_permitted"; refused: Refused[] };

/*
 * What this window's session may do, against what a view calls. The engine's
 * catalogue says which permission every operation needs, and its
 * `session-permissions-read` operation says which the signed-in principal
 * holds. Together they let a view say "your sign-in may not do this" before a
 * click. The engine still decides: nothing here allows anything.
 */

export type SessionPermissions = SuccessPayload<"session-permissions-read">;

/** The permission each operation needs, from the engine's own catalogue. */
export type OperationActions = ReadonlyMap<string, string>;

interface CatalogueEndpoint {
	operation: string;
	action?: { action?: string } | null;
}

export function operationActions(endpoints: readonly CatalogueEndpoint[]): OperationActions {
	const actions = new Map<string, string>();
	for (const endpoint of endpoints) {
		const action = endpoint.action?.action;
		if (typeof action === "string") actions.set(endpoint.operation, action);
	}
	return actions;
}

/**
 * Whether the session holds a permission. Unknown permissions (not read yet)
 * and an engine that does not enforce access admit everything; a grant on any
 * part of the data counts, because the engine narrows what it returns.
 */
export function holds(permissions: SessionPermissions | undefined, action: string): boolean {
	if (!permissions?.enforced) return true;
	return permissions.grants.some((grant) => grant.action === action);
}

export interface Refused {
	operation: string;
	/** The permission the operation needs and the session lacks. */
	action: string;
}

/** The operations among `operations` this session may not call. */
export function refusedOperations(
	operations: readonly string[],
	actions: OperationActions,
	permissions: SessionPermissions | undefined,
): Refused[] {
	return operations.flatMap((operation) => {
		const action = actions.get(operation);
		return action && !holds(permissions, action) ? [{ operation, action }] : [];
	});
}

/** A permission as a person reads it: `security admin`. */
export const permissionText = (action: string) => action.replaceAll("_", " ");

/** The distinct permissions a list of refusals names, in words. */
export function missingPermissions(refused: readonly Refused[]): string {
	return [...new Set(refused.map((entry) => permissionText(entry.action)))].join(", ");
}

/** What the engine says about who may call what: its catalogue and this session's grants. */
export interface SessionAccess {
	actions: OperationActions;
	permissions: SessionPermissions | undefined;
}

/**
 * A view's state against what its instance offers and what this session may
 * do: the catalogue first, then the session's permissions, then the capabilities.
 */
export function viewState(path: string, offer: InstanceOffer, access?: SessionAccess): ViewState {
	const needs = VIEW_NEEDS[path];
	if (!needs) return { kind: "ready", experimental: [] };
	const unserved = needs.operations.filter((operation) => !offer.operations.has(operation));
	if (unserved.length > 0) return { kind: "unserved", operations: unserved };
	if (access) {
		const refused = refusedOperations(needs.operations, access.actions, access.permissions);
		if (refused.length > 0) return { kind: "not_permitted", refused };
	}
	const declared = needs.capabilities.map(
		(name): CapabilityState =>
			offer.capabilities.find((capability) => capability.name === name) ?? {
				name,
				status: "unavailable",
				limitation: "This instance does not declare it.",
			},
	);
	const unavailable = declared.filter((capability) => capability.status === "unavailable");
	if (unavailable.length > 0) return { kind: "unavailable", capabilities: unavailable };
	return {
		kind: "ready",
		experimental: declared.filter((capability) => capability.status === "experimental"),
	};
}

/** The changes a view offers that this session may not make. Empty when it may make them all. */
export function refusedChanges(path: string, access: SessionAccess): Refused[] {
	return refusedOperations(VIEW_NEEDS[path]?.changes ?? [], access.actions, access.permissions);
}

/** What the native registry says about a project's instance. A subset of `ProjectInstance`. */
export interface InstanceLifecycle {
	state: "starting" | "ready" | "stopping" | "stopped" | "failed";
	detail: string;
}

/** A tracked instance that is not running, in the registry's own words. */
export interface InstanceNotReady {
	kind: "instance";
	state: Exclude<InstanceLifecycle["state"], "ready">;
	detail: string;
}

/**
 * Whether a project's instance runs, which comes before what the instance
 * serves: a view is available when its project's instance runs. An instance
 * the registry does not track (attached elsewhere, or not yet listed) gates
 * nothing, since the handshake and catalogue decide for it. A tracked instance
 * that is starting, stopping, stopped or failed says so, with the registry's
 * detail, instead of letting the view fail on its first request.
 */
export function lifecycleState(instance: InstanceLifecycle | undefined): InstanceNotReady | null {
	if (!instance || instance.state === "ready") return null;
	return { kind: "instance", state: instance.state, detail: instance.detail };
}
