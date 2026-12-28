import { newId } from "../shared/lib/values.ts";
import { Connection } from "./model/connection";
import { QueryTab, type QueryType } from "./model/queries";
import type { ConnectomeSettings } from "./model/settings";

/** A new tab, which shows its results the way the settings say. */
export function createBaseQuery({ appearance }: ConnectomeSettings, type: QueryType): QueryTab {
	return QueryTab.assert({
		id: newId(),
		type,
		name: "New query",
		resultMode: appearance.defaultResultMode,
		emptyResultMode: appearance.defaultEmptyResultMode,
	});
}

/** A new connection with one tab open. */
export function createBaseConnection(settings: ConnectomeSettings): Connection {
	const tab = createBaseQuery(settings, "config");
	return Connection.assert({ id: newId(), queries: [tab], activeQuery: tab.id });
}
