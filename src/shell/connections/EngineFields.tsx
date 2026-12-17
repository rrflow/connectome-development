import { Alert, Button, SegmentedControl, Stack, Text, TextInput } from "@mantine/core";
import { useState } from "react";
import {
	endpointProblem,
	loopbackTls,
	splitEndpoint,
	sshProblem,
} from "~/rrflow/client/runtime-profile";
import type { Connection } from "~/shell/config/model/connection";
import { EngineAnswer } from "./EngineAnswer";
import type { ConnectionFieldsProps } from "./fields";

const PROTOCOLS = [
	{ value: "http", label: "HTTP on this machine" },
	{ value: "https", label: "HTTPS" },
];

type Expected = "runtimeInstance" | "runtimeSshHost" | "runtimeCredential" | "runtimeProject";

/** What a project's engine is expected to be, and where its parts are. All may be left empty. */
const EXPECTED: { field: Expected; label: string; placeholder: string; description: string }[] = [
	{
		field: "runtimeInstance",
		label: "Expected instance ID (optional)",
		placeholder: "rrflow-instance",
		description: "Refuse an engine at this address that says it is another instance.",
	},
	{
		field: "runtimeSshHost",
		label: "SSH host (optional)",
		placeholder: "devstation",
		description:
			"A host from your SSH config, for an engine on another machine. It listens on 127.0.0.1 there and Connectome forwards the same port while the project is open. Needs the desktop app.",
	},
	{
		field: "runtimeCredential",
		label: "Operator credential file (optional)",
		placeholder: "/home/me/projects/atlas/.rrflow/credentials/local-operator.json",
		description:
			"Where the credential is kept. Only the path is saved; the desktop app reads the file when you sign in.",
	},
	{
		field: "runtimeProject",
		label: "Project folder (optional)",
		placeholder: "/home/me/projects/atlas",
		description:
			"The folder whose engine this profile opens. Connectome uses it to match the profile to the project it starts and stops.",
	},
];

/**
 * The engine a connection reaches, and how. The rules are the ones the native
 * client applies when the project opens, so what it would refuse is said here.
 */
export function EngineFields({ value, onChange }: ConnectionFieldsProps) {
	const { protocol, host } = value.endpoint;
	const [dropped, setDropped] = useState("");
	const setProtocol = (next: Connection["endpoint"]["protocol"]) =>
		onChange((draft) => {
			draft.endpoint.protocol = next;
		});
	const setHost = (text: string) => {
		// A pasted address fills the protocol too; what comes after its host is not part of it.
		const split = splitEndpoint(text);
		setDropped(split?.dropped ?? "");
		onChange((draft) => {
			draft.endpoint = split
				? { protocol: split.protocol, host: split.host }
				: { ...draft.endpoint, host: text.trim() };
		});
	};
	const setExpected = (field: Expected, text: string) =>
		onChange((draft) => {
			draft[field] = text || undefined;
		});
	const problemOf = (field: Expected) =>
		field === "runtimeSshHost" && value.runtimeSshHost
			? sshProblem(value.runtimeSshHost, protocol, host)
			: null;

	return (
		<Stack>
			<SegmentedControl
				data={PROTOCOLS}
				value={protocol}
				onChange={(next) => setProtocol(next === "https" ? "https" : "http")}
			/>
			<TextInput
				label="RRD host"
				description="The host and port, or paste the whole address and it is split for you."
				placeholder="localhost:9477"
				value={host}
				error={host && endpointProblem(protocol, host)}
				onChange={(event) => setHost(event.currentTarget.value)}
			/>
			<EngineAnswer connection={value} />
			{dropped && (
				<Text
					fz="sm"
					c="slate"
				>
					Only the protocol and host were kept. {dropped} is not part of an engine
					address.
				</Text>
			)}
			{loopbackTls(protocol, host) && (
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
						onClick={() => setProtocol("http")}
					>
						Switch to HTTP
					</Button>
				</Alert>
			)}
			{value.target !== "diagnostics" &&
				EXPECTED.map(({ field, ...input }) => (
					<TextInput
						key={field}
						{...input}
						value={value[field] ?? ""}
						error={problemOf(field)}
						onChange={(event) => setExpected(field, event.currentTarget.value)}
						// Not while typing: a folder's name may have a space in it.
						onBlur={(event) => setExpected(field, event.currentTarget.value.trim())}
					/>
				))}
		</Stack>
	);
}
