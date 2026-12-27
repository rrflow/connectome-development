import { Alert, Badge, Box, Stack, Switch, Table, Text, Tooltip } from "@mantine/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatCount, formatTime } from "~/shared/lib/format";
import { Explained } from "~/shared/ui/Explained";
import { PrimaryTitle } from "~/shared/ui/text/PrimaryTitle";
import {
	type DeveloperFeatureState,
	readDeveloperFeatures,
	setDeveloperFeature,
} from "./developer";
import { featureName, phaseText } from "./words";

export interface FeatureSwitchesProps {
	/** The window's connection to this project's engine. */
	profile: string;
	sessionKey: string;
	/** Whether this sign-in may turn a feature on or off. */
	mayChange: boolean;
}

/** How often the counts are read again, in milliseconds. */
const REFRESH = 10_000;

/**
 * The features the engine holds a switch for. The engine keeps each switch,
 * so turning one on here turns it on for everyone who uses this engine.
 */
export function FeatureSwitches({ profile, sessionKey, mayChange }: FeatureSwitchesProps) {
	const queryClient = useQueryClient();
	const key = ["rrd-developer-features", sessionKey];
	const features = useQuery({
		queryKey: key,
		refetchInterval: REFRESH,
		retry: false,
		queryFn: () => readDeveloperFeatures(profile),
	});
	const change = useMutation({
		mutationFn: ({ feature, on }: { feature: DeveloperFeatureState; on: boolean }) =>
			setDeveloperFeature(profile, feature, on),
		onSettled: () => {
			queryClient.invalidateQueries({ queryKey: key });
			queryClient.invalidateQueries({ queryKey: ["rrd-project-branches", sessionKey] });
		},
	});
	const failure = change.error ?? features.error;

	return (
		<Stack gap="lg">
			<Box>
				<Explained help="A developer feature is something still being built. The engine keeps its switch and counts each time it is used, so you can see whether it is being reached before it is finished.">
					<PrimaryTitle>Developer features</PrimaryTitle>
				</Explained>
				<Text c="dimmed">
					Each is switched on or off in the engine, for everyone who uses this engine.
				</Text>
			</Box>
			{failure && (
				<Alert
					color="red"
					title="The engine refused"
				>
					{failure.message}
				</Alert>
			)}
			{!mayChange && (
				<Alert title="You can look, not change">
					This sign-in may see the features. Turning one on or off needs the developer
					feature admin permission.
				</Alert>
			)}
			<Table
				aria-label="Developer features"
				verticalSpacing="sm"
			>
				<Table.Thead>
					<Table.Tr>
						<Table.Th>Feature</Table.Th>
						<Table.Th>Stage</Table.Th>
						<Table.Th>On</Table.Th>
						<Table.Th>Last changed</Table.Th>
						<Table.Th>Used</Table.Th>
						<Table.Th>Refused while off</Table.Th>
						<Table.Th>Last used</Table.Th>
					</Table.Tr>
				</Table.Thead>
				<Table.Tbody>
					{(features.data?.features ?? []).map((feature) => {
						const phase = phaseText(feature.phase);
						return (
							<Table.Tr key={feature.feature}>
								<Table.Td>
									<Text fw={600}>{featureName(feature.feature)}</Text>
									<Text
										c="dimmed"
										size="sm"
									>
										{feature.summary}
									</Text>
								</Table.Td>
								<Table.Td>
									<Tooltip label={phase.meaning}>
										<Badge variant="light">{phase.label}</Badge>
									</Tooltip>
								</Table.Td>
								<Table.Td>
									<Switch
										aria-label={`${featureName(feature.feature)} on`}
										checked={feature.enabled}
										disabled={!mayChange || change.isPending}
										onChange={(event) =>
											change.mutate({
												feature,
												on: event.currentTarget.checked,
											})
										}
									/>
								</Table.Td>
								<Table.Td>
									{feature.changed_at_unix_ms
										? `${formatTime(feature.changed_at_unix_ms)}${feature.changed_by ? ` by ${feature.changed_by}` : ""}`
										: `Never (starts ${feature.enabled_by_default ? "on" : "off"})`}
								</Table.Td>
								<Table.Td>{formatCount(feature.uses_since_start)}</Table.Td>
								<Table.Td>{formatCount(feature.refused_since_start)}</Table.Td>
								<Table.Td>{formatTime(feature.last_used_at_unix_ms)}</Table.Td>
							</Table.Tr>
						);
					})}
				</Table.Tbody>
			</Table>
			<Text
				c="dimmed"
				size="sm"
			>
				The two counts start again each time the engine starts.
			</Text>
		</Stack>
	);
}
