import { Tabs } from "@mantine/core";
import type { RrdSessionClient } from "~/rrflow/session";
import type { RuntimeLens } from "../types";
import { ModelsTab } from "./models-tab";
import { SchemaDiagram } from "./schema-diagram";

/** The Schema view: the live schema as a diagram, and a browser of each table's rows. */
export function SchemaView({
	client,
	sessionKey,
	onOpenLens,
}: {
	client: RrdSessionClient;
	sessionKey: string;
	onOpenLens: (lens: RuntimeLens) => void;
}) {
	return (
		<Tabs
			defaultValue="diagram"
			keepMounted={false}
		>
			<Tabs.List mb="md">
				<Tabs.Tab value="diagram">Diagram</Tabs.Tab>
				<Tabs.Tab value="browse">Browse tables</Tabs.Tab>
			</Tabs.List>
			<Tabs.Panel value="diagram">
				<SchemaDiagram
					client={client}
					sessionKey={sessionKey}
				/>
			</Tabs.Panel>
			<Tabs.Panel value="browse">
				<ModelsTab
					client={client}
					sessionKey={sessionKey}
					onOpenLens={onOpenLens}
				/>
			</Tabs.Panel>
		</Tabs>
	);
}
