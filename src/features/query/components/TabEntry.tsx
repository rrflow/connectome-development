import { type BoxProps, type ElementProps } from "@mantine/core";
import clsx from "clsx";
import { useContextMenu } from "mantine-contextmenu";
import { useState } from "react";
import { adapter } from "~/adapter";
import { DesktopAdapter } from "~/adapter/desktop";
import { ActionButton } from "~/components/ActionButton";
import { Entry } from "~/components/Entry";
import { Icon } from "~/components/Icon";
import { EditableText } from "~/features/query/components/controls/EditableText";
import { LiveIndicator } from "~/features/query/components/controls/LiveIndicator";
import { useSetting } from "~/hooks/app/config";
import { useStable } from "~/hooks/state/stable";
import { useIsLight } from "~/hooks/ui/theme";
import {
	iconArrowUpRight,
	iconClose,
	iconCopy,
	iconFile,
	iconQuery,
	iconSearch,
	iconText,
} from "~/shared/assets/icons";
import type { QueryTab, QueryType } from "~/shared/types";
import { uniqueName } from "~/shared/util/text/helpers";
import { useConfigStore } from "~/shell/stores/config";
import { useQueryWorkspace } from "../hooks/useQueryWorkspace";
import classes from "./TabsPane.module.scss";

/** One tab in the list: its name, type, live state and actions. */
const TYPE_ICONS: Record<QueryType, string> = {
	config: iconQuery,
	file: iconFile,
};

export interface TabEntryProps extends BoxProps, ElementProps<"button"> {
	query: QueryTab;
	queries: QueryTab[];
	isActive: boolean;
	isLive: boolean;
	isDragging: boolean;
	onActivate: (id: string) => void;
	onRemoveQuery: (id: string) => void;
}

export function TabEntry({
	query,
	queries,
	isActive,
	isLive,
	isDragging,
	onActivate,
	onRemoveQuery,
	...other
}: TabEntryProps) {
	const { addQueryTab, updateQueryTab } = useConfigStore.getState();
	const { showContextMenu } = useContextMenu();
	const [isRenaming, setIsRenaming] = useState(false);
	const [queryQuickClose] = useSetting("behavior", "queryQuickClose");
	const { connection } = useQueryWorkspace();
	const isLight = useIsLight();

	const explorerName = adapter.platform === "darwin" ? "Finder" : "Explorer";

	const handleActivate = useStable(() => {
		onActivate(query.id);
	});

	const removeOthers = useStable((id: string, dir: number) => {
		const index = queries.findIndex((q) => q.id === id);

		for (const [i, query] of queries.entries()) {
			if (
				query.id !== id &&
				(dir === 0 || (dir === -1 && i < index) || (dir === 1 && i > index))
			) {
				onRemoveQuery(query.id);
			}
		}
	});

	const renameQuery = useStable((id: string, newName: string) => {
		if (!connection) return;

		const existing = queries.filter((q) => q.id !== id).map((q) => q.name ?? "");
		const name = uniqueName(newName || "New query", existing);

		updateQueryTab(connection, {
			id,
			name,
		});
	});

	const handleQuickRemove = useStable((e: React.MouseEvent) => {
		e.stopPropagation();
		onRemoveQuery(query.id);
	});

	const buildContextMenu = showContextMenu([
		{
			key: "open",
			title: "Open",
			icon: <Icon path={iconArrowUpRight} />,
			onClick: handleActivate,
		},
		{
			key: "duplicate",
			title: "Duplicate",
			icon: <Icon path={iconCopy} />,
			onClick: () => {
				if (!connection) return;

				addQueryTab(connection, {
					type: "config",
					name: query.name?.replace(/ \d+$/, ""),
					query: query.query,
					variables: query.variables,
				});
			},
		},
		{
			key: "rename",
			title: "Rename",
			icon: <Icon path={iconText} />,
			onClick: () => setIsRenaming(true),
		},
		{
			hidden: query.type !== "file",
			key: "open-in-explorer",
			title: `Reveal in ${explorerName}`,
			icon: <Icon path={iconSearch} />,
			onClick: () => {
				if (adapter instanceof DesktopAdapter) {
					adapter.openInExplorer(query);
				}
			},
		},
		{
			key: "close-div",
		},
		{
			key: "close",
			title: "Close",
			disabled: queries.length === 1,
			onClick: () => onRemoveQuery(query.id),
		},
		{
			key: "close-others",
			title: "Close Others",
			disabled: queries.length === 1,
			onClick: () => removeOthers(query.id, 0),
		},
		{
			key: "close-before",
			title: "Close queries Before",
			disabled: queries.length === 1 || queries.findIndex((q) => q.id === query.id) === 0,
			onClick: () => removeOthers(query.id, -1),
		},
		{
			key: "close-after",
			title: "Close queries After",
			disabled:
				queries.length === 1 ||
				queries.findIndex((q) => q.id === query.id) >= queries.length - 1,
			onClick: () => removeOthers(query.id, 1),
		},
	]);

	return (
		<Entry
			key={query.id}
			isActive={isActive}
			onClick={handleActivate}
			className={clsx(classes.query, isDragging && classes.queryDragging)}
			onContextMenu={buildContextMenu}
			leftSection={<Icon path={TYPE_ICONS[query.type]} />}
			rightSection={
				<>
					{isLive && (
						<LiveIndicator
							className={classes.queryLive}
							color={isActive ? "white" : "red"}
							mr={-4}
						/>
					)}

					{queryQuickClose && (
						<ActionButton
							size="sm"
							variant="transparent"
							component="div"
							className={classes.queryClose}
							onClick={handleQuickRemove}
							color={isActive && isLight ? "white" : undefined}
							label="Close query"
						>
							<Icon
								path={iconClose}
								size="sm"
							/>
						</ActionButton>
					)}
				</>
			}
			{...other}
		>
			<EditableText
				value={query.name || ""}
				onChange={(value) => renameQuery(query.id, value)}
				activationMode="double-click"
				editable={isRenaming}
				onEditableChange={setIsRenaming}
				withDecoration
				style={{
					outline: "none",
					textOverflow: "ellipsis",
					overflow: "hidden",
				}}
			/>
		</Entry>
	);
}
