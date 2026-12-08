import {
	Alert,
	Box,
	Button,
	Collapse,
	Group,
	Indicator,
	Loader,
	Select,
	Text,
	TextInput,
	Tooltip,
} from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { fork, sleep } from "radash";
import { useMemo } from "react";
import { Updater } from "use-immer";
import { useStable } from "~/hooks/state/stable";
import { useIsLight } from "~/hooks/ui/theme";
import { CONNECTION_PROTOCOLS } from "~/shared/config/constants";
import { Connection, Protocol } from "~/shared/types";
import { connectionUri, isHostLocal } from "~/shared/util/text/helpers";

const ENDPOINT_PATTERN = /^(.+?):\/\/(.+)$/;

export interface ConnectionAddressDetailsProps {
	value: Connection;
	withProtocol?: boolean;
	withHostname?: boolean;
	onChange: Updater<Connection>;
}

export function ConnectionAddressDetails({
	value,
	withProtocol,
	withHostname,
	onChange,
}: ConnectionAddressDetailsProps) {
	const isLight = useIsLight();

	const { protocol, hostname } = value.authentication;

	const protocols = useMemo(() => {
		const [remote, local] = fork(CONNECTION_PROTOCOLS, (p) => p.remote);

		return [
			{
				group: "Remote",
				items: remote,
			},
			{
				group: "Local",
				items: local,
			},
		];
	}, []);

	const handleEndpointChange = useStable((e: React.ChangeEvent<HTMLInputElement>) => {
		onChange((draft) => {
			const content = e.target.value;
			const result = content.match(ENDPOINT_PATTERN);

			draft.authentication.hostname = content;

			if (result === null) {
				return;
			}

			const [, protocol, hostname] = result;
			const isValid = CONNECTION_PROTOCOLS.some((p) => p.value === protocol);

			if (!isValid) {
				return;
			}

			draft.authentication.protocol = protocol as Protocol;
			draft.authentication.hostname = hostname;
		});
	});

	const isMemory = protocol === "mem";
	const isIndexDB = protocol === "indxdb";
	const isLocalhost = isHostLocal(hostname);
	const isSecure = protocol === "https" || protocol === "wss";

	const showProtocol = withProtocol ?? true;
	const showHostname = withHostname ?? true;
	const showSslNotice = isLocalhost && isSecure;
	const insecureVariant = protocol === "wss" ? "ws" : "http";

	const placeholder = isMemory
		? "Not applicable"
		: isIndexDB
			? "database_name"
			: "example.com:8000";

	const {
		data: status,
		isFetched: statusReady,
		isFetching: statusFetching,
	} = useQuery({
		queryKey: ["connect-status", { protocol, hostname }],
		enabled: !!protocol && !!hostname,
		queryFn: async ({ signal }) => {
			// Reachability is RRD's public liveness operation (`health-live`). RRD
			// speaks HTTP, so a WebSocket scheme is probed over its HTTP pair.
			await sleep(500);
			if (signal.aborted) return;

			const scheme = protocol === "wss" ? "https" : protocol === "ws" ? "http" : protocol;
			try {
				const origin = new URL(connectionUri(scheme as Protocol, hostname)).origin;
				const response = await fetch(new URL("/v1/health/live", origin), { signal });
				return response.ok;
			} catch {
				return false;
			}
		},
	});

	const showStatus = protocol !== "indxdb" && protocol !== "mem" && statusReady;

	return (
		<Box>
			<Group maw={500}>
				{showProtocol && (
					<Select
						data={protocols}
						maw={showHostname ? 112 : undefined}
						flex={1}
						value={protocol}
						onChange={(value) =>
							onChange((draft) => {
								const proto = value as Protocol;

								draft.authentication.protocol = proto;

								if (value === "mem" || value === "indxdb") {
									draft.authentication.mode = "none";
								}
							})
						}
					/>
				)}
				{showHostname && (
					<TextInput
						flex={1}
						name="hostname"
						value={hostname}
						disabled={isMemory}
						placeholder={placeholder}
						onChange={handleEndpointChange}
						rightSection={
							statusFetching ? (
								<Loader
									color="obsidian.5"
									size={16}
								/>
							) : (
								showStatus && (
									<Tooltip
										label={
											status
												? "RRFlow endpoint is reachable"
												: "RRFlow endpoint is not reachable"
										}
									>
										<Indicator
											processing
											color={status ? "green" : "red"}
										/>
									</Tooltip>
								)
							)
						}
					/>
				)}
			</Group>

			<Collapse in={showSslNotice}>
				<Alert
					title="SSL verification"
					color="orange"
					mt="md"
				>
					<Text>
						If you do not have SSL configured for your local database you may need to
						use the {insecureVariant.toUpperCase()} protocol to avoid connection issues.
					</Text>
					<Button
						size="xs"
						mt="md"
						color={isLight ? "obsidian.9" : "obsidian.0"}
						variant="light"
						onClick={() =>
							onChange((draft) => {
								draft.authentication.protocol = insecureVariant;
							})
						}
					>
						Switch to {insecureVariant.toUpperCase()} protocol
					</Button>
				</Alert>
			</Collapse>
		</Box>
	);
}
