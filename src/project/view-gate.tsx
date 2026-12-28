import { Alert, Badge, Button, Stack, Text } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { connectionProject } from "~/rrflow/projects/instances";
import { describeRrdError, RrdRuntimeClient } from "~/rrflow/runtime";
import {
	type InstanceOffer,
	lifecycleState,
	missingPermissions,
	refusedChanges,
	VIEW_NEEDS,
	viewState,
} from "~/rrflow/views";
import { iconErrorCircle } from "~/shared/assets/icons";
import { Explained } from "~/shared/ui/Explained";
import { Icon } from "~/shared/ui/icon/Icon";
import { useServingStore } from "~/shell/stores/serving";
import { useProject } from "./context";
import { useSessionAccess } from "./session-access";

/**
 * Shows a view only when its project's engine runs and serves what the view calls. While the
 * catalogue is unread the view waits. A failed read is reported separately from
 * a missing operation; only an observed offer admits the gated view.
 */
export function ViewGate({ path, children }: { path: string; children: ReactNode }) {
	const { endpoint, connection, handshake } = useProject();
	const project = connectionProject(connection);
	const instance = useServingStore((state) => (project ? state.instances[project] : undefined));
	const lifecycle = lifecycleState(instance);
	const access = useSessionAccess(path);
	const needed = path in VIEW_NEEDS;
	const catalogue = useQuery({
		queryKey: [
			"rrd-catalogue",
			endpoint,
			connection.runtimeInstance,
			connection.runtimeSshHost,
		],
		enabled: needed && Boolean(handshake),
		staleTime: Number.POSITIVE_INFINITY,
		retry: false,
		queryFn: async () => {
			const offer = await new RrdRuntimeClient(
				endpoint,
				connection.runtimeInstance,
				connection.runtimeSshHost,
			).catalogue();
			if (
				![offer?.endpoints, offer?.websocket_endpoints].every(
					(operations) =>
						Array.isArray(operations) &&
						operations.every(
							(operation) => operation && typeof operation.operation === "string",
						),
				)
			) {
				throw new Error("The engine returned an invalid operation catalogue.");
			}
			return offer;
		},
	});
	if (lifecycle) {
		return (
			<Alert
				color={lifecycle.state === "failed" ? "red" : "yellow"}
				title={`This project's engine is ${lifecycle.state}`}
				icon={<Icon path={iconErrorCircle} />}
			>
				<Text size="sm">{lifecycle.detail}</Text>
			</Alert>
		);
	}
	if (!needed) return <>{children}</>;
	if (catalogue.isError) {
		return (
			<Alert
				color="red"
				title="Engine capabilities could not be checked"
			>
				<Stack gap="xs">
					<Text size="sm">{describeRrdError(catalogue.error)}</Text>
					<Button
						onClick={() => void catalogue.refetch()}
						loading={catalogue.isFetching}
					>
						Retry capability check
					</Button>
				</Stack>
			</Alert>
		);
	}
	if (!handshake || !catalogue.data) {
		return (
			<Alert title="Checking what this engine serves">
				Waiting for the engine's capabilities before opening this view.
			</Alert>
		);
	}

	const offer: InstanceOffer = {
		operations: new Set(
			[...catalogue.data.endpoints, ...catalogue.data.websocket_endpoints].map(
				(endpoint) => endpoint.operation,
			),
		),
		capabilities: handshake.service.capabilities.map((capability) => ({
			name: capability.name,
			status: capability.status,
			limitation: capability.limitation ?? undefined,
		})),
	};
	const state = viewState(path, offer, access);
	const refused = refusedChanges(path, access);
	if (state.kind === "unserved") {
		return (
			<Alert
				color="yellow"
				title="This engine does not serve what this view needs"
				icon={<Icon path={iconErrorCircle} />}
			>
				<Text size="sm">Missing operations: {state.operations.join(", ")}.</Text>
			</Alert>
		);
	}
	if (state.kind === "not_permitted") {
		return (
			<Alert
				color="yellow"
				title="Your sign-in may not open this view"
				icon={<Icon path={iconErrorCircle} />}
			>
				<Text size="sm">
					The engine needs the permission {missingPermissions(state.refused)} for it, and
					the principal this window signed in as does not hold it. Someone who manages
					access can give it a role that does.
				</Text>
			</Alert>
		);
	}
	if (state.kind === "unavailable") {
		return (
			<Alert
				color="yellow"
				title="This engine marks a capability this view needs as unavailable"
				icon={<Icon path={iconErrorCircle} />}
			>
				<Stack gap={2}>
					{state.capabilities.map((capability) => (
						<Text
							size="sm"
							key={capability.name}
						>
							{capability.name}: {capability.limitation ?? "no reason stated"}
						</Text>
					))}
				</Stack>
			</Alert>
		);
	}
	return (
		<Stack gap="xs">
			{state.experimental.length > 0 && (
				<Explained
					about="what is experimental here"
					help={state.experimental.map((capability) => (
						<Text
							key={capability.name}
							size="sm"
							mb="xs"
						>
							<b>{capability.name}</b>:{" "}
							{capability.limitation ?? "the engine states no limit"}
						</Text>
					))}
				>
					<Badge color="blue">Experimental</Badge>
				</Explained>
			)}
			{refused.length > 0 && (
				<Alert
					color="yellow"
					title="You may read this, not change it"
				>
					<Text size="sm">
						Changing anything here needs the permission {missingPermissions(refused)},
						which the principal this window signed in as does not hold. The engine would
						refuse the change.
					</Text>
				</Alert>
			)}
			{children}
		</Stack>
	);
}
