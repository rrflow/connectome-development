import { Badge, Group, SimpleGrid, Stack, Text } from "@mantine/core";
import type { RrdQueryView } from "~/rrflow/session";
import { formatCount, formatSize, shortDigest } from "~/shared/lib/format";
import { Section } from "~/shared/ui/Section";
import { Stat } from "~/shared/ui/Stat";
import { PlanAnalysis } from "./PlanAnalysis";
import { PlanCandidates } from "./PlanCandidates";
import { PlanReadPaths } from "./PlanReadPaths";
import { PolicyAdmission } from "./PolicyAdmission";

/** How the engine chose to answer one query, from that query's own result. */
export function PlanAnswer({ result }: { result: RrdQueryView }) {
	const { plan, execution } = result;
	return (
		<Section
			title="How the engine answered"
			description="The plan the engine bound for this query and what running it cost. Every value here came back with the query's rows."
		>
			<Stack gap="md">
				<Group gap="xs">
					<Badge
						variant="light"
						color={plan.exact ? "green" : "orange"}
					>
						{plan.exact ? "exact answer" : "approximate answer"}
					</Badge>
					<Badge variant="outline">order: {plan.deterministic_order}</Badge>
					<Badge variant="outline">access: {plan.authorization_boundary}</Badge>
					{execution.truncated && <Badge color="orange">truncated</Badge>}
				</Group>
				<PolicyAdmission admission={result.configuration} />
				<PlanCandidates result={result} />
				<SimpleGrid cols={{ base: 2, md: 4, xl: 6 }}>
					<Stat
						label="Versions read"
						value={formatCount(execution.selected_versions)}
					/>
					<Stat
						label="Rows returned"
						value={formatCount(execution.returned_rows)}
					/>
					<Stat
						label="Bytes returned"
						value={formatSize(execution.output_bytes)}
						title={`${formatCount(execution.output_bytes)} bytes`}
					/>
					<Stat
						label="Known at cursor"
						value={formatCount(result.known_at_cursor)}
					/>
					<Stat
						label="Schema revision"
						value={formatCount(result.schema_revision)}
					/>
					<Stat
						label="Security policy revision"
						value={formatCount(plan.security_policy_revision)}
						title="Zero means an explicitly unsecured local development engine"
					/>
					<Stat
						label="Plan digest"
						value={shortDigest(plan.plan_sha256)}
						title={plan.plan_sha256}
					/>
					<Stat
						label="Authorization digest"
						value={shortDigest(plan.authorization_sha256)}
						title={plan.authorization_sha256}
					/>
				</SimpleGrid>
				<PlanReadPaths result={result} />
				{execution.analysis ? (
					<PlanAnalysis analysis={execution.analysis} />
				) : (
					<Text
						fz="sm"
						c="slate"
					>
						The engine attached no run analysis to this result.
					</Text>
				)}
			</Stack>
		</Section>
	);
}
