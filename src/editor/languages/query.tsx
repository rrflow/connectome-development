import type { Command } from "@codemirror/view";
import { executeGraphql, tryParseParams } from "~/connection/connection";
import { getConnection } from "~/shared/util/connection/connection";

/**
 * Execute the contents of the editor as a GraphQL query
 */
export const executeGraphqlEditorQuery: Command = () => {
	const connection = getConnection();

	if (!connection) {
		return false;
	}

	tryParseParams(connection.graphqlVariables).then((params) => {
		executeGraphql(connection.graphqlQuery, params);
	});

	return true;
};
