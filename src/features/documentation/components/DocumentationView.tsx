import { Stack } from "@mantine/core";
import { useSetting } from "~/hooks/app/config";
import { useIntent } from "~/hooks/app/routing";
import type { RrdSessionClient } from "~/rrflow/session";
import type { CodeLang } from "~/shared/types";
import { EXAMPLE_LANGUAGES } from "../services/operation-examples";
import { OperationReference } from "./OperationReference";
import { TableGuide } from "./TableGuide";

export interface DocumentationWorkspace {
	client: RrdSessionClient;
	sessionKey: string;
	endpoint: string;
	/** The engram instance; absent until the engine has answered. */
	instance?: string;
	/** Whether a session is open. The guide reads the schema, so it needs one. */
	hasSession: boolean;
}

/**
 * The project's documentation: a guide to reading and writing its own tables,
 * then every operation the engine serves. The reference is public, so it
 * reads without a session; the guide appears once one is open.
 */
export function DocumentationView({ workspace }: { workspace: DocumentationWorkspace }) {
	const [, setLanguage] = useSetting("behavior", "docsLanguage");

	// The command palette switches the example language from anywhere.
	useIntent("docs-switch-language", ({ lang }) => {
		if (EXAMPLE_LANGUAGES.some((language) => language.value === lang)) {
			setLanguage(lang as CodeLang);
		}
	});

	return (
		<Stack gap="xl">
			{workspace.hasSession && workspace.instance && (
				<TableGuide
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
