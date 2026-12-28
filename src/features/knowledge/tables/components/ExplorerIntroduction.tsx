import { Button, Group, Text } from "@mantine/core";
import { Introduction } from "~/features/knowledge/tables/components/Introduction";
import { adapter } from "~/platform/current-adapter";
import { iconExplorer, iconOpen, iconPlus, iconTable } from "~/shared/assets/icons";
import { Icon } from "~/ui/icon/Icon";
import { useExplorerWorkspace } from "../hooks/useExplorerWorkspace";

const SOURCE = "https://github.com/rrflow/connectome-development";

/** What the Explorer is for, until a table is open. `table` is one its example reads. */
export function ExplorerIntroduction({ table }: { table: string }) {
	const { open } = useExplorerWorkspace();
	return (
		<Introduction
			title="Explorer"
			icon={iconExplorer}
			snippet={{
				language: "rrflowql",
				title: "RRFlowQL",
				code: `
					-- Read a table's records as they are now
					FROM record:${table} AT VALID ${Date.now()} KNOWN HEAD PROJECT * LIMIT 10
				`,
			}}
		>
			<Text>
				The explorer view provides an easy way to browse your tables and records without
				writing any queries. Choose a table on the left.
			</Text>
			<Group>
				<Button
					variant="gradient"
					leftSection={<Icon path={iconPlus} />}
					onClick={() => open("knowledge/models?tab=design")}
				>
					Create a table
				</Button>
				<Button
					leftSection={<Icon path={iconTable} />}
					onClick={() => open("knowledge/models")}
				>
					Open the schema
				</Button>
				<Button
					color="obsidian"
					rightSection={<Icon path={iconOpen} />}
					onClick={() => void adapter.openUrl(SOURCE)}
				>
					Learn more
				</Button>
			</Group>
		</Introduction>
	);
}
