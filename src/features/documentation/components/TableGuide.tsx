import { Alert, Box, Group, Loader, Paper, Select, Stack, Text } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { CodeBlock } from "~/components/CodeBlock";
import { describeRrdError } from "~/rrflow/runtime";
import type { RrdSchemaView, RrdSessionClient } from "~/rrflow/session";
import { EXAMPLE_LANGUAGES, exampleLanguage } from "~/shared/config/example-languages";
import type { CodeLang } from "~/shared/types";
import { Section } from "~/shared/ui/Section";
import { useSetting } from "~/shell/config/useSetting";
import { useConfigStore } from "~/shell/stores/config";
import { documentedCalls } from "../services/documented-calls";
import { documentedTables, guideEntries } from "../services/guide";
import { requestExamples } from "../services/request-examples";
import classes from "./style.module.scss";

export interface TableGuideProps {
	/** The saved connection, which keeps the chosen table between visits. */
	connection: string;
	client: RrdSessionClient;
	/** Changes when the session does, so nothing read under an old one is shown. */
	sessionKey: string;
	endpoint: string;
	instance: string;
}

/**
 * How to read and write one of this project's own tables: each request is
 * built by the native layer from the engine's contract against the table's
 * schema, and printed here in the chosen language. A table gets only the
 * requests its model supports.
 */
export function TableGuide({
	connection,
	client,
	sessionKey,
	endpoint,
	instance,
}: TableGuideProps) {
	const [saved, setSaved] = useSetting("behavior", "docsLanguage");
	const language = exampleLanguage(saved);
	// The chosen table, kept on the saved connection between visits.
	const remembered = useConfigStore(
		(state) => state.connections.find((entry) => entry.id === connection)?.docsTable ?? "",
	);
	const remember = (table: string) =>
		useConfigStore.getState().updateConnection({ id: connection, docsTable: table });

	// The Explorer reads the schema under the same key, so the two share one read.
	const schema = useQuery<RrdSchemaView>({
		queryKey: ["rrd-schema", sessionKey],
		queryFn: () => client.schema(),
		retry: false,
	});
	const tables = useMemo(
		() => documentedTables(schema.data?.tables ?? [], remembered),
		[schema.data, remembered],
	);
	const table = tables.selected;
	const calls = useQuery({
		queryKey: ["rrd-documentation", sessionKey, table],
		queryFn: () => documentedCalls(client.profile, table as string),
		enabled: table !== null,
		retry: false,
	});
	const entries = useMemo(() => guideEntries(calls.data ?? []), [calls.data]);
	const target = { endpoint, instance };
	const title = EXAMPLE_LANGUAGES.find((entry) => entry.value === language)?.title;

	return (
		<Section
			title="Your data"
			description="How to read and write one of this project's tables. Each request is built from the engine's contract against the table's schema."
			rightSection={
				<Group gap="sm">
					<Select
						aria-label="Example language"
						data={EXAMPLE_LANGUAGES.map(({ value, label }) => ({ value, label }))}
						value={language}
						onChange={(next) => next && setSaved(next as CodeLang)}
						allowDeselect={false}
						w={160}
					/>
					<Select
						aria-label="Table"
						placeholder="No table to document"
						data={tables.names}
						value={table}
						onChange={(next) => next && remember(next)}
						allowDeselect={false}
						searchable
						disabled={tables.names.length === 0}
						w={220}
					/>
				</Group>
			}
		>
			{(schema.isPending || (table !== null && calls.isPending)) && (
				<Group gap="xs">
					<Loader size="xs" />
					<Text c="slate">Reading the schema...</Text>
				</Group>
			)}
			{schema.isError && (
				<Alert
					color="red"
					title="The schema could not be read"
				>
					{describeRrdError(schema.error)}
				</Alert>
			)}
			{calls.isError && (
				<Alert
					color="red"
					title={`The requests for ${table} could not be built`}
				>
					{describeRrdError(calls.error)}
				</Alert>
			)}
			{schema.data && tables.names.length === 0 && (
				<Text c="slate">
					This project's schema has no table the engine reads by rows yet. The reference
					below lists every operation.
				</Text>
			)}
			{table !== null && (
				<Stack gap="lg">
					{entries.map(({ article, call }) => (
						<Paper
							key={article.topic}
							p="lg"
							className={classes.apiOperation}
							data-guide={article.topic}
						>
							<Group
								align="flex-start"
								wrap="nowrap"
								gap="xl"
							>
								<Stack
									flex={1}
									miw={0}
									gap="sm"
								>
									<Text
										fw={700}
										fz="lg"
										c="bright"
									>
										{article.title}
									</Text>
									<Text>{article.body(table)}</Text>
								</Stack>
								<Box
									w="55%"
									miw={0}
								>
									<CodeBlock
										title={title}
										value={requestExamples(call, target)[language]}
									/>
								</Box>
							</Group>
						</Paper>
					))}
				</Stack>
			)}
		</Section>
	);
}
