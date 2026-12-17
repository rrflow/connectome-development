import { Badge, Group, Loader, Text } from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { useQuery } from "@tanstack/react-query";
import { endpointProblem, endpointUrl } from "~/rrflow/client/runtime-profile";
import { describeRrdError, isUnreachable, RrdRuntimeClient } from "~/rrflow/runtime";
import type { Connection } from "~/shell/config/model/connection";

/** How long after the last keystroke the engine is asked, in milliseconds. */
const ASK_AFTER = 500;

/** What the engine at the typed address says: who it is, or why it does not answer. */
export function EngineAnswer({ connection }: { connection: Connection }) {
	const { endpoint, runtimeInstance, runtimeSshHost } = connection;
	const address = endpointProblem(endpoint.protocol, endpoint.host)
		? null
		: endpointUrl(endpoint);
	const [asked] = useDebouncedValue(address, ASK_AFTER);
	const [instance] = useDebouncedValue(runtimeInstance, ASK_AFTER);
	const reach = useQuery({
		queryKey: ["rrd-profile-probe", asked, instance],
		enabled: asked !== null && !runtimeSshHost,
		retry: false,
		staleTime: 0,
		queryFn: () => new RrdRuntimeClient(asked ?? "", instance).handshake(),
	});

	if (runtimeSshHost) {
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
	if (address === null || asked === null) return null;
	// An answer is only shown for the address on screen.
	if (reach.isFetching || asked !== address) {
		return (
			<Group gap="xs">
				<Loader size={14} />
				<Text fz="sm">Asking the engine at this address…</Text>
			</Group>
		);
	}
	if (reach.isError) {
		const silent = isUnreachable(reach.error);
		return (
			<Group
				gap="xs"
				wrap="nowrap"
				align="flex-start"
			>
				<Badge
					variant="dot"
					flex="none"
					color={silent ? "yellow" : "red"}
				>
					{silent ? "Not reachable" : "Refused"}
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
