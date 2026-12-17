import { Alert, Badge, Button, Group, Paper, Text, TextInput } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { isTauri } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { useEffect, useRef } from "react";
import { isSessionHeld } from "~/rrflow/connection/closed-sessions";
import type { RrdHandshake } from "~/rrflow/runtime";
import type { RrdConnectionView, RrdConnectRequest, RrdSessionClient } from "~/rrflow/session";
import { sessionQueryKey } from "~/rrflow/session";
import { iconErrorCircle, iconKey, iconOpenFolder, iconPower } from "~/shared/assets/icons";
import { formatMoment, formatSpan } from "~/shared/lib/format";
import { Hint } from "~/shared/ui/glossary/Hint";
import { Term } from "~/shared/ui/glossary/Term";
import { Icon } from "~/shared/ui/icon/Icon";
import type { Connection } from "~/shell/config/model/connection";
import { persistCurrentConfig } from "~/shell/config/sync";
import { useConfigStore } from "~/shell/stores/config";
import classes from "../style.module.scss";
import { PasswordSignIn, type RrdPasswordSignIn } from "./PasswordSignIn";

/**
 * Connections whose session the operator closed in this app run. A saved
 * credential reopens a session automatically on arrival, but never after the
 * operator chose to disconnect.
 */
const closedByOperator = new Set<string>();

export interface SessionPanelProps {
	client: RrdSessionClient;
	connection: Connection;
	endpoint: string;
	handshake: RrdHandshake | undefined;
	/** The native session when it belongs to this endpoint and instance. */
	session: RrdConnectionView | null;
	/** A native session held for another endpoint or instance. */
	foreign: RrdConnectionView | null;
	/** Whether the native session state has been read, so `session` is known. */
	ready: boolean;
}

export function SessionPanel({
	client,
	connection,
	endpoint,
	handshake,
	session,
	foreign,
	ready,
}: SessionPanelProps) {
	const queryClient = useQueryClient();
	const updateConnection = useConfigStore((state) => state.updateConnection);
	const credentialPath = connection.runtimeCredential ?? "";

	const connect = useMutation({
		// With a typed name and password the credential file is not used.
		mutationFn: async (typed: RrdPasswordSignIn | undefined) => {
			if (!handshake) {
				throw new Error("Complete the public RRD handshake first");
			}
			// A changed endpoint closes only this profile's previous session.
			if (foreign) {
				await client.disconnect();
			}
			// The native connect also takes a typed name and password.
			const request: RrdConnectRequest & { password_sign_in?: RrdPasswordSignIn } = {
				endpoint,
				instance: handshake.service.instance.id,
				credential_path: credentialPath,
				...(typed ? { password_sign_in: typed } : {}),
			};
			return client.connect(request);
		},
		onSuccess: async (view) => {
			try {
				await persistCurrentConfig();
				notifications.hide(`session-save-${connection.id}`);
			} catch (error) {
				notifications.show({
					id: `session-save-${connection.id}`,
					color: "orange",
					autoClose: false,
					title: "Project session open, but not saved",
					message: `Connectome could not save this connection for reopening: ${error instanceof Error ? error.message : String(error)}`,
				});
			}
			queryClient.setQueryData(sessionQueryKey(connection.id), view);
		},
	});

	const disconnect = useMutation({
		mutationFn: () => client.disconnect(),
		onMutate: () => closedByOperator.add(connection.id),
		onSettled: () => queryClient.setQueryData(sessionQueryKey(connection.id), null),
	});

	// Reopen the session from the saved credential once per handshake, unless
	// the operator closed it or another instance's session is open. A session
	// held for this same instance at an old address is the engine having
	// restarted elsewhere, which a restart does; that one is reopened too. A
	// project started again in the shared engine keeps its address, so the
	// address alone does not say that this was tried.
	const attempted = useRef<string | null>(null);
	const { mutate: openSession } = connect;
	const instance = handshake?.service.instance.id;
	const greeted = handshake?.connected_at_unix_ms;
	const moved = foreign !== null && foreign.instance === instance;
	const canAutoOpen =
		isTauri() &&
		ready &&
		!session &&
		(!foreign || moved) &&
		Boolean(handshake) &&
		Boolean(credentialPath) &&
		!closedByOperator.has(connection.id) &&
		!isSessionHeld(connection.id, greeted);
	useEffect(() => {
		const reached = `${connection.id} ${endpoint} ${greeted}`;
		if (!canAutoOpen || attempted.current === reached) return;
		attempted.current = reached;
		openSession(undefined);
	}, [canAutoOpen, connection.id, endpoint, greeted, openSession]);

	const browse = async () => {
		const selected = await open({
			title: "Select the RRD operator credential file",
			multiple: false,
			directory: false,
			filters: [{ name: "RRD credential", extensions: ["json"] }],
		});
		if (typeof selected === "string") {
			updateConnection({ id: connection.id, runtimeCredential: selected });
		}
	};

	if (!isTauri()) {
		return (
			<Alert
				color="blue"
				title="Looking inside the engram needs the desktop app"
			>
				The operator credential and session token stay in Connectome's native process, so
				the records, vectors, and storage views run only in the desktop build.
			</Alert>
		);
	}

	if (session) {
		return (
			<Paper
				px="lg"
				py="sm"
				className={classes.session}
			>
				<Group justify="space-between">
					<Group gap="sm">
						<Badge
							variant="dot"
							color="green"
						>
							<Term id="session">Session</Term> open
						</Badge>
						<Text fz="sm">
							Signed in as{" "}
							<Text
								span
								inherit
								fw={600}
							>
								{session.principal}
							</Text>{" "}
							since {formatMoment(session.connected_at_unix_ms)} ·{" "}
							<Hint
								label={`The engine ends a session after ${formatSpan(session.session.idle_timeout_ms)} without a renewal, and after ${formatSpan(session.session.absolute_timeout_ms)} in any case. Connectome renews it, or opens a fresh one, before either happens.`}
							>
								renews automatically
							</Hint>
						</Text>
					</Group>
					<Button
						variant="subtle"
						color="red"
						size="xs"
						leftSection={<Icon path={iconPower} />}
						loading={disconnect.isPending}
						onClick={() => disconnect.mutate()}
					>
						Disconnect
					</Button>
				</Group>
			</Paper>
		);
	}

	return (
		<Paper
			p="lg"
			className={classes.session}
		>
			<Group gap="xs">
				<Text
					fz="lg"
					fw={650}
				>
					Sign in to look inside this engram
				</Text>
				<Badge
					variant="dot"
					color={connect.isPending ? "yellow" : "gray"}
				>
					{connect.isPending ? "Opening" : "No session"}
				</Badge>
			</Group>
			<Text
				fz="sm"
				mt={4}
			>
				Choose the operator credential file RRFlow created when it installed this engram.
				Connectome's native process reads it; the credential and the session token never
				reach this window.
			</Text>
			<Group
				mt="md"
				align="flex-end"
			>
				<TextInput
					flex={1}
					label="Operator credential file"
					placeholder="<project>/.rrflow/credentials/local-operator.json"
					leftSection={<Icon path={iconKey} />}
					value={credentialPath}
					onChange={(event) =>
						updateConnection({
							id: connection.id,
							runtimeCredential: event.currentTarget.value || undefined,
						})
					}
				/>
				<Button
					variant="light"
					leftSection={<Icon path={iconOpenFolder} />}
					onClick={browse}
				>
					Browse
				</Button>
				<Button
					disabled={!handshake || !credentialPath}
					loading={connect.isPending}
					onClick={() => {
						closedByOperator.delete(connection.id);
						connect.mutate(undefined);
					}}
				>
					Open session
				</Button>
			</Group>

			<PasswordSignIn
				ready={Boolean(handshake)}
				opening={connect.isPending}
				onSignIn={(typed) => {
					closedByOperator.delete(connection.id);
					connect.mutate(typed);
				}}
			/>

			{foreign && (
				<Text
					fz="sm"
					mt="sm"
					c="slate"
				>
					A session to {foreign.instance} at {foreign.endpoint} is open; opening this one
					closes it.
				</Text>
			)}

			{connect.isError && (
				<Alert
					mt="md"
					color="red"
					title="Session rejected"
					icon={<Icon path={iconErrorCircle} />}
				>
					{connect.error instanceof Error ? connect.error.message : "Unknown RRD error"}
				</Alert>
			)}
		</Paper>
	);
}
