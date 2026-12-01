import { Box, Button, Group, Text } from "@mantine/core";
import { ReactFlowProvider } from "@xyflow/react";
import { memo, useEffect } from "react";
import { Panel, PanelGroup } from "react-resizable-panels";
import { adapter } from "~/adapter";
import { Icon } from "~/components/Icon";
import { Introduction } from "~/components/Introduction";
import { PanelDragger } from "~/components/Pane/dragger";
import { TablesPane } from "~/components/TablesPane";
import { useConnectionAndView, useIntent, useViewFocus } from "~/hooks/app/routing";
import { useConnection, useIsConnected } from "~/hooks/connection/connection";
import { useTables } from "~/hooks/connection/schema";
import { useStable } from "~/hooks/state/stable";
import { usePanelMinSize } from "~/hooks/ui/panels";
import { useRequireDatabase } from "~/modals/require-database";
import { useDesigner } from "~/providers/Designer";
import { iconDesigner, iconEye, iconOpen, iconPlus } from "~/shared/assets/icons";
import { syncConnectionSchema } from "~/shared/util/connection/schema";
import { dispatchIntent } from "~/shared/util/platform/intents";
import { useConfigStore } from "~/shell/stores/config";
import { useInterfaceStore } from "~/shell/stores/interface";
import { TableGraphPane } from "../TableGraphPane";
import { useTableList } from "./useTableList";

const TableGraphPaneLazy = memo(TableGraphPane);

export function DesignerView() {
	const { openTableCreator: _openTableCreator } = useInterfaceStore.getState();
	const { updateConnection } = useConfigStore.getState();
	const { design, stopDesign, active, isDesigning } = useDesigner();
	const designerTableList = useConnection((c) => c?.designerTableList);
	const openTableCreator = useRequireDatabase(_openTableCreator);

	const [connection] = useConnectionAndView();
	const isConnected = useIsConnected();
	const tables = useTables();
	const tableList = useTableList();

	const buildContextMenu = useStable((table: string) => [
		{
			key: "open",
			title: "Open designer",
			icon: <Icon path={iconDesigner} />,
			onClick: () => design(table),
		},
		{
			key: "open",
			title: "Focus table",
			icon: <Icon path={iconEye} />,
			onClick: () => dispatchIntent("focus-table", { table }),
		},
	]);

	const closeTableList = useStable(() => {
		if (!connection) return;

		updateConnection({
			id: connection,
			designerTableList: false,
		});
	});

	useEffect(() => {
		if (!isConnected) {
			stopDesign();
		}
	}, [isConnected, stopDesign]);

	useIntent("design-table", ({ table }) => {
		design(table);
	});

	useViewFocus("designer", () => {
		syncConnectionSchema();
	});

	const emptySchema = tables.length === 0;
	const [minSize, ref] = usePanelMinSize(275);

	return (
		<Box
			h="100%"
			ref={ref}
			pr="lg"
			pb="lg"
			pl={{ base: "lg", md: 0 }}
		>
			<PanelGroup
				direction="horizontal"
				style={{ opacity: minSize === 0 ? 0 : 1 }}
			>
				{(designerTableList || emptySchema) && (
					<>
						<Panel
							defaultSize={minSize}
							minSize={minSize}
							maxSize={35}
							id="tables"
							order={1}
						>
							<TablesPane
								{...tableList}
								icon={iconDesigner}
								closeDisabled={emptySchema}
								onTableSelect={design}
								onTableContextMenu={buildContextMenu}
								onClose={closeTableList}
							/>
						</Panel>
						<PanelDragger />
					</>
				)}
				<Panel
					minSize={minSize}
					id="graph"
					order={2}
				>
					{tables.length > 0 ? (
						<ReactFlowProvider>
							<TableGraphPaneLazy
								tables={tables}
								active={isDesigning ? active : null}
								setActiveTable={design}
							/>
						</ReactFlowProvider>
					) : (
						<Introduction
							title="Designer"
							icon={iconDesigner}
							snippet={{
								language: "rrflowql",
								title: "RRFlowQL",
								code: `
									-- Declare a new table
									DEFINE TABLE person;
									
									-- Define a table field
									DEFINE FIELD name ON person TYPE string;

									-- Define an index on the field
									DEFINE INDEX unique_name ON person
										FIELDS name UNIQUE;
								`,
							}}
						>
							<Text>
								The designer view allows you to visually design your database schema
								without writing queries.
							</Text>
							<Group>
								<Button
									flex={1}
									variant="gradient"
									leftSection={<Icon path={iconPlus} />}
									disabled={!isConnected}
									onClick={openTableCreator}
								>
									Create table
								</Button>
								<Button
									flex={1}
									color="obsidian"
									variant="light"
									rightSection={<Icon path={iconOpen} />}
									onClick={() =>
										adapter.openUrl(
											"https://github.com/rrflow/connectome-development",
										)
									}
								>
									Learn more
								</Button>
							</Group>
						</Introduction>
					)}
				</Panel>
			</PanelGroup>
		</Box>
	);
}

export default DesignerView;
