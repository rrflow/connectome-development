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
import { sleep } from "radash";
import { Updater } from "use-immer";
import { useStable } from "~/hooks/state/stable";
import { useIsLight } from "~/hooks/ui/theme";
import { CONNECTION_PROTOCOLS } from "~/shared/config/constants";
import { Connection, Protocol } from "~/shared/types";
import { isHostLocal, rrdOrigin } from "~/shared/util/text/helpers";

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

	const protocols = CONNECTION_PROTOCOLS;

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

	const isLocalhost = isHostLocal(hostname);
	const isSecure = protocol === "https";

	const showProtocol = withProtocol ?? true;
	const showHostname = withHostname ?? true;
	const showSslNotice = isLocalhost && isSecure;
	const insecureVariant = "http";
	const placeholder = "localhost:9477";

	const {
		data: status,
		isFetched: statusReady,
		isFetching: statusFetching,
	} = useQuery({
		queryKey: ["connect-status", { protocol, hostname }],
		enabled: !!protocol && !!hostname,
		queryFn: async ({ signal }) => {
			// Reachability is RRD's public liveness operation (`health-live`).
			await sleep(500);
			if (signal.aborted) return;

			try {
				const origin = rrdOrigin(protocol, hostname);
				const response = await fetch(new URL("/v1/health/live", origin), { signal });
				return response.ok;
			} catch {
				return false;
			}
		},
	});

	const showStatus = statusReady;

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
								draft.authentication.protocol = value as Protocol;
							})
						}
					/>
				)}
				{showHostname && (
					<TextInput
						flex={1}
						name="hostname"
						value={hostname}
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
						If your local RRD engine does not serve TLS you may need to use the{" "}
						{insecureVariant.toUpperCase()} protocol to avoid connection issues.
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
