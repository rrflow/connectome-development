import { Alert, Button, Group, Stack } from "@mantine/core";
import { closeModal, openModal } from "@mantine/modals";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useImmer } from "use-immer";
import { isDesktop } from "~/platform";
import { connectionProblems, reachChanged } from "~/rrflow/client/runtime-profile";
import { describeRrdError } from "~/rrflow/runtime";
import { RrdSessionClient, sessionQueryKey } from "~/rrflow/session";
import { Form } from "~/shared/ui/controls/Form";
import { PrimaryTitle } from "~/shared/ui/text/PrimaryTitle";
import type { Connection } from "~/shell/config/model/connection";
import { persistCurrentConfig } from "../config/sync";
import { useConfigStore } from "../stores/config";
import { ConnectionPart } from "./ConnectionPart";
import { ConnectionProblem } from "./ConnectionProblem";
import { ControlPlaneFields } from "./ControlPlaneFields";
import { EngineFields } from "./EngineFields";
import { LabelFields } from "./LabelFields";
import { NameFields } from "./NameFields";

const MODAL = "connection-edit";

/** Opens the window a saved connection is changed in. */
export function openConnectionEditor(connection: Connection) {
	openModal({
		modalId: MODAL,
		title: <PrimaryTitle>Edit connection</PrimaryTitle>,
		size: "xl",
		withCloseButton: true,
		children: <ConnectionEditor saved={connection} />,
	});
}

/** Saves the changed connection. One that could not be saved stays as it was. */
async function save(saved: Connection, changed: Connection) {
	const { updateConnection } = useConfigStore.getState();
	updateConnection(changed);
	try {
		await persistCurrentConfig();
	} catch (cause) {
		const { connections, setConnections } = useConfigStore.getState();
		setConnections(connections.map((entry) => (entry.id === saved.id ? saved : entry)));
		throw new Error(`The change was not saved: ${describeRrdError(cause)}`);
	}
}

function ConnectionEditor({ saved }: { saved: Connection }) {
	const cache = useQueryClient();
	const [connection, setConnection] = useImmer(saved);
	const [saving, setSaving] = useState(false);
	const [failure, setFailure] = useState<string | null>(null);
	const fields = { value: connection, onChange: setConnection };
	const controlPlane = connection.target === "control-plane";
	const problems = connectionProblems(connection);

	/** The open session reached the engine the connection named before. */
	const leaveEngine = async () => {
		if (controlPlane || !isDesktop || !reachChanged(saved, connection)) return;
		try {
			await new RrdSessionClient(connection.id).disconnect();
		} catch (cause) {
			throw new Error(
				`Saved. The session to the old engine did not close: ${describeRrdError(cause)}`,
			);
		} finally {
			cache.setQueryData(sessionQueryKey(connection.id), null);
		}
	};

	const submit = async () => {
		if (saving || problems.length > 0) return;
		setSaving(true);
		setFailure(null);
		try {
			await save(saved, connection);
			await leaveEngine();
			closeModal(MODAL);
		} catch (cause) {
			setFailure(cause instanceof Error ? cause.message : String(cause));
		} finally {
			setSaving(false);
		}
	};

	return (
		<Form onSubmit={submit}>
			<Stack
				gap="xl"
				mt="md"
			>
				<ConnectionPart
					title="Project"
					about="An icon and name for this profile."
				>
					<NameFields {...fields} />
				</ConnectionPart>
				{controlPlane ? (
					<ConnectionPart
						title="Enterprise endpoint"
						about="The RRFlow enterprise control plane this profile opens."
					>
						<ControlPlaneFields {...fields} />
					</ConnectionPart>
				) : (
					<ConnectionPart
						title="Engine"
						about="Where the RRD engine answers. A change closes the session open to the old engine."
					>
						<EngineFields {...fields} />
					</ConnectionPart>
				)}
				<ConnectionPart
					title="Labels"
					about="Labels to filter the project list by."
				>
					<LabelFields {...fields} />
				</ConnectionPart>
				{failure && (
					<Alert
						color="red"
						title="Not done"
					>
						{failure}
					</Alert>
				)}
				<ConnectionProblem problems={problems} />
				<Group grow>
					<Button
						color="obsidian"
						onClick={() => closeModal(MODAL)}
					>
						Close
					</Button>
					<Button
						type="submit"
						variant="gradient"
						disabled={problems.length > 0}
						loading={saving}
					>
						Save changes
					</Button>
				</Group>
			</Stack>
		</Form>
	);
}
