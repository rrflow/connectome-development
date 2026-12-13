import { useQuery } from "@tanstack/react-query";
import {
	STORED_PARAMETER_NAMES_QUERY,
	storedParameterNames,
	storedParameterNamesKey,
} from "~/rrflow/client/query-parameters";

/** What the hook needs of the session's client: one query. */
interface Queries {
	query: (text: string) => Promise<{ rows: Parameters<typeof storedParameterNames>[0] }>;
}

/**
 * The names of the parameters the engine keeps with the schema, offered after
 * `$` beside the Variables pane's own. Read once for a session and again when
 * the Parameters view changes one; none while there is no engine, or when the
 * read is refused.
 */
export function useStoredParameterNames(
	client: Queries | null | undefined,
	sessionKey: string,
): string[] {
	const names = useQuery({
		queryKey: storedParameterNamesKey(sessionKey),
		queryFn: async () =>
			storedParameterNames((await client?.query(STORED_PARAMETER_NAMES_QUERY))?.rows ?? []),
		enabled: Boolean(client),
		retry: false,
	});
	return names.data ?? [];
}
