import { Alert, Box, Button, Group, PasswordInput, Stack, Text, TextInput } from "@mantine/core";
import { closeModal, openModal } from "@mantine/modals";
import { useQueryClient } from "@tanstack/react-query";
import { isTauri } from "@tauri-apps/api/core";
import { useState } from "react";
import { useImmer } from "use-immer";
import { ConnectionNameDetails } from "~/components/ConnectionDetails/connection";
import { ConnectionLabelsDetails } from "~/components/ConnectionDetails/labels";
import { RuntimeEndpointDetails } from "~/components/ConnectionDetails/runtime";
import { Form } from "~/components/Form";
import { PrimaryTitle } from "~/components/PrimaryTitle";
import { useStable } from "~/hooks/state/stable";
import { profileProblems, reachChanged } from "~/rrflow/client/runtime-profile";
import { describeRrdError } from "~/rrflow/runtime";
import { RrdSessionClient, sessionQueryKey } from "~/rrflow/session";
import type { Connection } from "~/shared/types";
import { persistCurrentConfig } from "~/shared/util/config/config";
import { useConfigStore } from "~/shell/stores/config";

const MODAL_ID = "connection-edit";

export function openConnectionEditModal(connection: Connection) {
	openModal({
		modalId: MODAL_ID,
		title: <PrimaryTitle>Edit connection</PrimaryTitle>,
		size: "xl",
		withCloseButton: true,
		children: <ConnectionEditor value={connection} />,
	});
}

/** Why a control-plane profile cannot be saved. */
function controlPlaneProblems(profile: Connection): string[] {
	const problems: string[] = [];
	if (!profile.name.trim()) problems.push("Give the control plane a name.");
	if (!profile.authentication.hostname.trim()) problems.push("Enter the control-plane host.");
	if (!profile.authentication.token) problems.push("Enter the enterprise access token.");
	return problems;
}

function Heading({ title, detail }: { title: string; detail: string }) {
	return (
		<Box mt="xl">
			<Text
				fz="xl"
				fw={600}
				c="bright"
			>
				{title}
			</Text>
			<Text>{detail}</Text>
		</Box>
	);
}

function ConnectionEditor({ value }: { value: Connection }) {
	const queryClient = useQueryClient();
	const [connection, setConnection] = useImmer(value);
	const [saving, setSaving] = useState(false);
	const [saveError, setSaveError] = useState<string | null>(null);
	const controlPlane = connection.target === "control-plane";
	const problems = controlPlane ? controlPlaneProblems(connection) : profileProblems(connection);

	const handleSave = useStable(async () => {
		if (saving || problems.length > 0) return;
		setSaving(true);
		setSaveError(null);
		const { connections, updateConnection, setConnections } = useConfigStore.getState();
		updateConnection(connection);
		try {
			await persistCurrentConfig();
		} catch (cause) {
			setConnections(connections);
			setSaveError(`The change was not saved: ${describeRrdError(cause)}`);
			setSaving(false);
			return;
		}
		// The open session reached the engine the profile named before; it is not this one's.
		if (!controlPlane && reachChanged(value, connection) && isTauri()) {
			try {
				await new RrdSessionClient(connection.id).disconnect();
			} catch (cause) {
				setSaveError(
					`Saved. The session to the old engine did not close: ${describeRrdError(cause)}`,
				);
				setSaving(false);
				return;
			} finally {
				queryClient.setQueryData(sessionQueryKey(connection.id), null);
			}
		}
		setSaving(false);
		closeModal(MODAL_ID);
	});

	return (
		<Form onSubmit={handleSave}>
			<Stack gap="md">
				<Heading
					title="Project"
					detail="An icon and name for this profile"
				/>
				<ConnectionNameDetails
					value={connection}
					onChange={setConnection}
				/>

				<Heading
					title={controlPlane ? "Enterprise endpoint" : "Engine"}
					detail={
						controlPlane
							? "The RRFlow enterprise control plane this profile opens"
							: "Where the RRD engine answers. A change closes the session open to the old engine."
					}
				/>
				{controlPlane ? (
					<Stack>
						<TextInput
							label="Control-plane host"
							placeholder="control.example.com"
							value={connection.authentication.hostname}
							onChange={(event) => {
								const hostname = event.currentTarget.value;
								setConnection((draft) => {
									draft.authentication.hostname = hostname;
								});
							}}
						/>
						<PasswordInput
							label="Enterprise access token"
							placeholder="rrf_ent_…"
							value={connection.authentication.token}
							onChange={(event) => {
								const token = event.currentTarget.value;
								setConnection((draft) => {
									draft.authentication.token = token;
								});
							}}
						/>
					</Stack>
				) : (
					<RuntimeEndpointDetails
						value={connection}
						onChange={setConnection}
						withRuntime={connection.target !== "diagnostics"}
					/>
				)}

				<Heading
					title="Labels"
					detail="Labels to filter the project list by"
				/>
				<ConnectionLabelsDetails
					value={connection}
					onChange={setConnection}
				/>

				{saveError && (
					<Alert
						color="red"
						title="Not done"
					>
						{saveError}
					</Alert>
				)}

				<Group mt="xl">
					<Button
						flex={1}
						color="obsidian"
						variant="light"
						onClick={() => closeModal(MODAL_ID)}
					>
						Close
					</Button>
					<Button
						flex={1}
						variant="gradient"
						disabled={problems.length > 0}
						loading={saving}
						type="submit"
					>
						Save changes
					</Button>
				</Group>
			</Stack>
		</Form>
	);
}
