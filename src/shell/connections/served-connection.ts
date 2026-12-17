import type { ServedEngram } from "~/rrflow/projects/served";
import { createBaseConnection } from "~/shell/config/defaults";
import { useConfigStore } from "~/shell/stores/config";

/**
 * The runtime connection that reaches the served engram. One connection per
 * engram project: it is found by the operator credential the installation
 * wrote, updated with the address the engine announced this time (the kernel
 * chooses the port), and created on first serve.
 */
export function resolveServedConnection(
	engram: ServedEngram,
	placement: { servedAs?: string; ownEngine?: boolean; scratch?: boolean } = {},
) {
	const { settings, connections, addConnection, updateConnection } = useConfigStore.getState();

	// What the engine serves it as now, else the name it is kept under.
	const placed = {
		runtimeName: engram.served_as ?? placement.servedAs,
		runtimeOwnEngine: placement.ownEngine || undefined,
		runtimeScratch: placement.scratch || undefined,
	};
	const host = engram.endpoint.replace(/^https?:\/\//, "");
	const existing = connections.find(
		(candidate) =>
			candidate.target === "runtime" &&
			candidate.runtimeCredential === engram.credential_path,
	);

	if (existing) {
		updateConnection({
			id: existing.id,
			runtimeInstance: engram.instance,
			runtimeProject: engram.project,
			...placed,
			endpoint: { protocol: "http", host },
		});

		return existing.id;
	}

	const base = createBaseConnection(settings);

	addConnection({
		...base,
		name:
			engram.project.replace(/\\/g, "/").split("/").filter(Boolean).at(-1) ?? "Local project",
		target: "runtime",
		runtimeInstance: engram.instance,
		runtimeCredential: engram.credential_path,
		runtimeProject: engram.project,
		...placed,
		endpoint: { protocol: "http", host },
	});

	return base.id;
}
