import type { Connection } from "~/shell/config/model/connection";

/** The two things Connectome can be connected to from here. */
export type ConnectionKind = "runtime" | "control-plane";

/** What a connection of one kind knows about the place it reaches. */
type Reach = Pick<
	Connection,
	| "endpoint"
	| "controlToken"
	| "runtimeInstance"
	| "runtimeSshHost"
	| "runtimeCredential"
	| "runtimeProject"
>;

interface Kind {
	label: string;
	/** What a connection is called until a person calls it something else. */
	name: string;
	endpoint: Connection["endpoint"];
}

export const KINDS: Record<ConnectionKind, Kind> = {
	runtime: {
		label: "RRD runtime",
		name: "Local RRFlow",
		endpoint: { protocol: "http", host: "localhost:9477" },
	},
	"control-plane": {
		label: "Enterprise control plane",
		name: "RRFlow Enterprise",
		endpoint: { protocol: "https", host: "" },
	},
};

export const kindOf = ({ target }: Connection): ConnectionKind =>
	target === "control-plane" ? "control-plane" : "runtime";

/** What the connection knows about the place it reaches now, to come back to. */
export function reachOf(connection: Connection): Reach {
	const { endpoint, controlToken, runtimeInstance } = connection;
	const { runtimeSshHost, runtimeCredential, runtimeProject } = connection;
	return {
		endpoint: { ...endpoint },
		controlToken,
		runtimeInstance,
		runtimeSshHost,
		runtimeCredential,
		runtimeProject,
	};
}

/**
 * Makes the draft one of the other kind. A name a person gave it stays, and
 * what was typed for that kind before, `left`, is there again.
 */
export function switchKind(draft: Connection, kind: ConnectionKind, left?: Reach) {
	if (draft.name === KINDS[kindOf(draft)].name) draft.name = KINDS[kind].name;
	draft.target = kind;
	const nothing: Reach = {
		endpoint: { ...KINDS[kind].endpoint },
		controlToken: undefined,
		runtimeInstance: undefined,
		runtimeSshHost: undefined,
		runtimeCredential: undefined,
		runtimeProject: undefined,
	};
	Object.assign(draft, left ?? nothing);
}

/** The address of an engine a link names, such as the one a control plane manages. */
export function linkedEndpoint(address: string | null): Connection["endpoint"] | null {
	if (!address || !URL.canParse(address)) return null;
	const { protocol, host } = new URL(address);
	if (protocol === "http:") return { protocol: "http", host };
	return protocol === "https:" ? { protocol: "https", host } : null;
}
