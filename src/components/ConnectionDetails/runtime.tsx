import {
	Alert,
	Badge,
	Button,
	Group,
	Loader,
	SegmentedControl,
	Stack,
	Text,
	TextInput,
} from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { type UseQueryResult, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { Updater } from "use-immer";
import {
	endpointProblem,
	loopbackTls,
	splitEndpoint,
	sshProblem,
} from "~/rrflow/client/runtime-profile";
import {
	describeRrdError,
	isUnreachable,
	type RrdHandshake,
	RrdRuntimeClient,
} from "~/rrflow/runtime";
import type { Connection } from "~/shared/types";

export interface RuntimeEndpointDetailsProps {
	value: Connection;
	onChange: Updater<Connection>;
	/** The fields only an RRD runtime profile has: instance, SSH, credential file and project folder. */
	withRuntime?: boolean;
}

/**
 * The engine a runtime profile reaches, and how. The checks shown are the
 * ones the native client applies when the project opens.
 */
export function RuntimeEndpointDetails({
	value,
	onChange,
	withRuntime = true,
}: RuntimeEndpointDetailsProps) {
	const { protocol, hostname } = value.authentication;
	const [dropped, setDropped] = useState("");
	const problem = hostname ? endpointProblem(protocol, hostname) : null;
	const ssh = value.runtimeSshHost ? sshProblem(value.runtimeSshHost, protocol, hostname) : null;

	const setHost = (text: string) => {
		// A pasted address fills the protocol too; anything after the host is not part of an origin.
		const split = splitEndpoint(text);
		setDropped(split?.dropped ?? "");
		onChange((draft) => {
			if (split) {
				draft.authentication.protocol = split.protocol;
				draft.authentication.hostname = split.hostname;
			} else {
				draft.authentication.hostname = text.trim();
			}
		});
	};

	// What the engine at the typed address says, half a second after typing stops.
	const [probe] = useDebouncedValue(
		{ protocol, hostname, instance: withRuntime ? value.runtimeInstance : undefined },
		500,
	);
	const probeable = !endpointProblem(probe.protocol, probe.hostname) && !value.runtimeSshHost;
	const reach = useQuery({
		queryKey: ["rrd-profile-probe", probe.protocol, probe.hostname, probe.instance],
		enabled: probeable,
		retry: false,
		staleTime: 0,
		queryFn: () =>
			new RrdRuntimeClient(
				`${probe.protocol}://${probe.hostname}`,
				probe.instance,
			).handshake(),
	});

	return (
		<Stack>
			<SegmentedControl
				value={protocol === "https" ? "https" : "http"}
				onChange={(next) =>
					onChange((draft) => {
						draft.authentication.protocol = next as "http" | "https";
					})
				}
				data={[
					{ value: "http", label: "HTTP on this machine" },
					{ value: "https", label: "HTTPS" },
				]}
			/>
			<TextInput
				label="RRD host"
				placeholder="localhost:9477"
				value={hostname}
				onChange={(event) => setHost(event.currentTarget.value)}
				error={problem}
				description="The host and port, or paste the whole address and it is split for you."
			/>
			<EngineAnswer
				probeable={probeable}
				ssh={Boolean(value.runtimeSshHost)}
				reach={reach}
			/>
			{dropped && (
				<Text
					fz="sm"
					c="slate"
				>
					Only the protocol and host were kept. {dropped} is not part of an engine
					address.
				</Text>
			)}
			{loopbackTls(protocol, hostname) && (
				<Alert
					color="orange"
					title="HTTPS on this machine"
				>
					<Text fz="sm">
						An engine on this machine serves plain HTTP unless it was given a
						certificate. If opening the project fails, switch to HTTP.
					</Text>
					<Button
						size="xs"
						mt="sm"
						variant="light"
						onClick={() =>
							onChange((draft) => {
								draft.authentication.protocol = "http";
							})
						}
					>
						Switch to HTTP
					</Button>
				</Alert>
			)}
			{withRuntime && (
				<>
					<TextInput
						label="Expected instance ID (optional)"
						placeholder="rrflow-instance"
						value={value.runtimeInstance ?? ""}
						onChange={(event) =>
							onChange((draft) => {
								draft.runtimeInstance = event.currentTarget.value || undefined;
							})
						}
						description="Refuse an engine at this address that says it is another instance."
					/>
					<TextInput
						label="SSH host (optional)"
						placeholder="devstation"
						value={value.runtimeSshHost ?? ""}
						error={ssh}
						onChange={(event) =>
							onChange((draft) => {
								draft.runtimeSshHost =
									event.currentTarget.value.trim() || undefined;
							})
						}
						description="A host from your SSH config, for an engine on another machine. It listens on 127.0.0.1 there and Connectome forwards the same port while the project is open. Needs the desktop app."
					/>
					<TextInput
						label="Operator credential file (optional)"
						placeholder="/home/me/projects/atlas/.rrflow/credentials/local-operator.json"
						value={value.runtimeCredential ?? ""}
						onChange={(event) =>
							onChange((draft) => {
								draft.runtimeCredential =
									event.currentTarget.value.trim() || undefined;
							})
						}
						description="Where the credential is kept. Only the path is saved; the desktop app reads the file when you sign in."
					/>
					<TextInput
						label="Project folder (optional)"
						placeholder="/home/me/projects/atlas"
						value={value.runtimeProject ?? ""}
						onChange={(event) =>
							onChange((draft) => {
								draft.runtimeProject =
									event.currentTarget.value.trim() || undefined;
							})
						}
						description="The folder whose engine this profile opens. Connectome uses it to match the profile to the project it starts and stops."
					/>
				</>
			)}
		</Stack>
	);
}

interface EngineAnswerProps {
	probeable: boolean;
	ssh: boolean;
	reach: UseQueryResult<RrdHandshake>;
}

/** The engine's answer at the typed address: reachable and who it is, or why not. */
function EngineAnswer({ probeable, ssh, reach }: EngineAnswerProps) {
	if (ssh) {
		return (
			<Text
				fz="sm"
				c="slate"
			>
				Through SSH the engine is asked when the project opens; typing here starts no SSH
				process.
			</Text>
		);
	}
	if (!probeable) return null;
	if (reach.isFetching) {
		return (
			<Group gap="xs">
				<Loader size={14} />
				<Text fz="sm">Asking the engine at this address…</Text>
			</Group>
		);
	}
	if (reach.isError) {
		return (
			<Group
				gap="xs"
				wrap="nowrap"
				align="flex-start"
			>
				<Badge
					variant="dot"
					color={isUnreachable(reach.error) ? "yellow" : "red"}
				>
					{isUnreachable(reach.error) ? "Not reachable" : "Refused"}
				</Badge>
				<Text
					fz="sm"
					style={{ overflowWrap: "anywhere" }}
				>
					{describeRrdError(reach.error)}
				</Text>
			</Group>
		);
	}
	if (!reach.data) return null;
	const { service } = reach.data;
	return (
		<Group gap="xs">
			<Badge
				variant="dot"
				color="green"
			>
				Reachable
			</Badge>
			<Text fz="sm">
				Instance{" "}
				<Text
					span
					ff="monospace"
				>
					{service.instance.id}
				</Text>
				, {service.implementation} {service.implementation_version}, RRD protocol v
				{service.protocol_version}
			</Text>
		</Group>
	);
}
