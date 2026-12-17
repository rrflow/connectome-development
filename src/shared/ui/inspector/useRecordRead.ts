import { useQuery } from "@tanstack/react-query";
import { type RecordReference, referenceKey, referenceQuery } from "~/rrflow/client/references";
import type { RrdSessionClient } from "~/rrflow/session";

/** The session records are read and written over. */
export interface RecordSession {
	client: RrdSessionClient;
	/** Changes whenever the session does, so cached reads never cross sessions. */
	sessionKey: string;
}

/** One record as the engine holds it now; its rows are empty when it holds none. */
export function useRecordRead(session: RecordSession, target: RecordReference | null) {
	const { client, sessionKey } = session;
	return useQuery({
		queryKey: [
			"inspector-record",
			sessionKey,
			target && `${target.family}:${referenceKey(target)}`,
		],
		enabled: target !== null,
		queryFn: () => {
			if (!target) throw new Error("no record is open");
			return client.query(referenceQuery(target));
		},
	});
}
