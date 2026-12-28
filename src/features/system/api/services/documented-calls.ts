/**
 * The requests the Documentation view shows for one table, built by the
 * native layer from the engine contract's own types (`rrd_documentation`).
 */
import { call } from "~/rrflow/session";

/** One request a reader can send, as the engine's catalogue and contract describe it. */
export interface RrdDocumentedCall {
	/** Which article shows it. */
	topic: string;
	operation: string;
	method: string;
	/** The catalogue's path template; `{transaction}` comes from the answer to the begin request. */
	path: string;
	authentication: "public" | "api_key" | "session_bearer";
	mutation: boolean;
	/** The whole request body. */
	envelope: {
		context: { idempotency_key?: string; deadline_unix_ms?: number };
		payload: unknown;
		[field: string]: unknown;
	};
}

/** The documented requests for `table`, read through the session `profile` holds. */
export function documentedCalls(profile: string, table: string): Promise<RrdDocumentedCall[]> {
	return call<RrdDocumentedCall[]>("rrd_documentation", { profile, request: { table } });
}
