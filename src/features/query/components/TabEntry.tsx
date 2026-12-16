import { useContextMenu } from "mantine-contextmenu";
import { type MouseEvent, useState } from "react";
import { adapter } from "~/adapter";
import { DesktopAdapter } from "~/adapter/desktop";
import { ActionButton } from "~/components/ActionButton";
import { Entry } from "~/components/Entry";
import { Icon } from "~/components/Icon";
import { useSetting } from "~/hooks/app/config";
import {
	iconArrowUpRight,
	iconClose,
	iconCopy,
	iconFile,
	iconQuery,
	iconSearch,
	iconText,
} from "~/shared/assets/icons";
import type { QueryTab } from "~/shared/types";
import { uniqueName } from "~/shared/util/text/helpers";
import { useConfigStore } from "~/shell/stores/config";
import { useQueryWorkspace } from "../hooks/useQueryWorkspace";
import { readQuery } from "../services/strategy";
import { EditableText } from "./controls/EditableText";
import { LiveIndicator } from "./controls/LiveIndicator";
import type { Drag } from "./controls/SortableList";
import classes from "./TabsPane.module.scss";

export interface TabEntryProps {
	tab: QueryTab;
	/** Every tab, in order. */
	tabs: QueryTab[];
	isActive: boolean;
	isLive: boolean;
	drag: Drag;
	onOpen: () => void;
	onClose: (ids: string[]) => void;
}

/** One open query: its name, whether it is followed, and what can be done with it. */
export function TabEntry({ tab, tabs, isActive, isLive, drag, onOpen, onClose }: TabEntryProps) {
	const { addQueryTab, updateQueryTab } = useConfigStore.getState();
	const { connection } = useQueryWorkspace();
	const { showContextMenu } = useContextMenu();
	const [renaming, setRenaming] = useState(false);
	const [closesQuickly] = useSetting("behavior", "queryQuickClose");
	const at = tabs.findIndex(({ id }) => id === tab.id);

	const rename = (name: string) => {
		const taken = tabs.filter(({ id }) => id !== tab.id).map((other) => other.name ?? "");
		updateQueryTab(connection, { id: tab.id, name: uniqueName(name || "New query", taken) });
	};

	// Its script and not its path, which is what a file tab keeps.
	const duplicate = async () =>
		addQueryTab(connection, {
			type: "config",
			name: tab.name?.replace(/ \d+$/, ""),
			query: await readQuery(tab),
			variables: tab.variables,
		});

	const closing = (key: string, title: string, closed: QueryTab[]) => ({
		key,
		title,
		disabled: closed.length === 0 || tabs.length === 1,
		onClick: () => onClose(closed.map(({ id }) => id)),
	});

	const menu = showContextMenu([
		{
			key: "open",
			title: "Open",
			icon: <Icon path={iconArrowUpRight} />,
			onClick: onOpen,
		},
		{
			key: "duplicate",
			title: "Duplicate",
			icon: <Icon path={iconCopy} />,
			onClick: () => void duplicate(),
		},
		{
			key: "rename",
			title: "Rename",
			icon: <Icon path={iconText} />,
			onClick: () => setRenaming(true),
		},
		{
			key: "reveal",
			hidden: tab.type !== "file",
			title: `Reveal in ${adapter.platform === "darwin" ? "Finder" : "Explorer"}`,
			icon: <Icon path={iconSearch} />,
			onClick: () => {
				if (adapter instanceof DesktopAdapter) adapter.openInExplorer(tab);
			},
		},
		{ key: "closing" },
		closing("close", "Close", [tab]),
		closing("close-others", "Close others", tabs.toSpliced(at, 1)),
		closing("close-before", "Close those before", tabs.slice(0, at)),
		closing("close-after", "Close those after", tabs.slice(at + 1)),
	]);

	return (
		<Entry
			{...drag.handle}
			className={classes.tab}
			data-dragging={drag.dragging || undefined}
			isActive={isActive}
			onClick={onOpen}
			onContextMenu={menu}
			leftSection={<Icon path={tab.type === "file" ? iconFile : iconQuery} />}
			rightSection={
				<>
					{isLive && (
						<LiveIndicator
							className={classes.live}
							color={isActive ? "white" : "red"}
						/>
					)}
					{closesQuickly && (
						<ActionButton
							component="div"
							size="sm"
							variant="transparent"
							className={classes.close}
							c={isActive ? "white" : undefined}
							label="Close query"
							onClick={(event: MouseEvent) => {
								event.stopPropagation();
								onClose([tab.id]);
							}}
						>
							<Icon
								path={iconClose}
								size="sm"
							/>
						</ActionButton>
					)}
				</>
			}
		>
			<EditableText
				value={tab.name ?? ""}
				editing={renaming}
				onEditing={setRenaming}
				onChange={rename}
			/>
		</Entry>
	);
}
