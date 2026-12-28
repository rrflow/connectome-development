import { Tabs } from "@mantine/core";
import type { RuntimeLens } from "~/project/types";
import type { RrdSessionClient } from "~/rrflow/session";
import { TableDesigner } from "../designer/designer-view";
import { DumpView } from "../dump/dump-view";
import { ImportView } from "../import/import-view";
import { ModelsTab } from "./models-tab";
import { SchemaDiagram } from "./schema-diagram";

/** The Schema view's tabs, in order; the route's `tab` search names one. */
export const SCHEMA_TABS = ["diagram", "browse", "design", "import", "file"] as const;
export type SchemaTab = (typeof SCHEMA_TABS)[number];

export function isSchemaTab(value: unknown): value is SchemaTab {
	return SCHEMA_TABS.includes(value as SchemaTab);
}

/** The Schema view: the live schema as a diagram, a browser of each table's rows, the table designer, file import, and the whole database as one file. */
export function SchemaView({
	connection,
	client,
	sessionKey,
	onOpenLens,
	tab,
	onTab,
	onDesign,
	table,
}: {
	/** The saved connection, which keeps the diagram's table list and pins. */
	connection: string;
	client: RrdSessionClient;
	sessionKey: string;
	onOpenLens: (lens: RuntimeLens) => void;
	tab: SchemaTab;
	onTab: (tab: SchemaTab) => void;
	/** Opens the designer on a table, or on a new table when none is named. */
	onDesign: (table?: string) => void;
	/** The table the designer or the import opens, from the route's `table` search. */
	table?: string;
}) {
	return (
		<Tabs
			value={tab}
			onChange={(value) => isSchemaTab(value) && onTab(value)}
			keepMounted={false}
		>
			<Tabs.List mb="md">
				<Tabs.Tab value="diagram">Diagram</Tabs.Tab>
				<Tabs.Tab value="browse">Browse tables</Tabs.Tab>
				<Tabs.Tab value="design">Design tables</Tabs.Tab>
				<Tabs.Tab value="import">Import rows</Tabs.Tab>
				<Tabs.Tab value="file">Database file</Tabs.Tab>
			</Tabs.List>
			<Tabs.Panel value="diagram">
				<SchemaDiagram
					connection={connection}
					client={client}
					sessionKey={sessionKey}
					onDesign={onDesign}
				/>
			</Tabs.Panel>
			<Tabs.Panel value="browse">
				<ModelsTab
					client={client}
					sessionKey={sessionKey}
					onOpenLens={onOpenLens}
				/>
			</Tabs.Panel>
			<Tabs.Panel value="design">
				<TableDesigner
					client={client}
					sessionKey={sessionKey}
					initial={table}
				/>
			</Tabs.Panel>
			<Tabs.Panel value="import">
				<ImportView
					client={client}
					sessionKey={sessionKey}
					initial={table}
				/>
			</Tabs.Panel>
			<Tabs.Panel value="file">
				<DumpView
					client={client}
					sessionKey={sessionKey}
				/>
			</Tabs.Panel>
		</Tabs>
	);
}
