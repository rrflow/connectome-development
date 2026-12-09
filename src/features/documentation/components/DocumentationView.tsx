import { Stack } from "@mantine/core";
import type { RrdSessionClient } from "~/rrflow/session";
import { OperationReference } from "./OperationReference";
import { ReferenceIntroduction } from "./ReferenceIntroduction";
import { TableGuide } from "./TableGuide";

export interface DocumentationWorkspace {
	/** The saved connection, which keeps the guide's chosen table. */
	connection: string;
	client: RrdSessionClient;
	sessionKey: string;
	endpoint: string;
	/** The engram instance; absent until the engine has answered. */
	instance?: string;
	/** Whether a session is open. The guide reads the schema, so it needs one. */
	hasSession: boolean;
}

/**
 * The project's documentation: which clients there are and where their own
 * references live, a guide to reading and writing its own tables,
 * then every operation the engine serves. The reference is public, so it
 * reads without a session; the guide appears once one is open.
 */
export function DocumentationView({ workspace }: { workspace: DocumentationWorkspace }) {
	return (
		<Stack gap="xl">
			<ReferenceIntroduction />
			{workspace.hasSession && workspace.instance && (
				<TableGuide
					connection={workspace.connection}
					client={workspace.client}
					sessionKey={workspace.sessionKey}
					endpoint={workspace.endpoint}
					instance={workspace.instance}
				/>
			)}
			<OperationReference
				endpoint={workspace.endpoint}
				instance={workspace.instance}
			/>
		</Stack>
	);
}
