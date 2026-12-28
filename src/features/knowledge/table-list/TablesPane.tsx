import { Badge, Divider, ScrollArea, Stack, Text, TextInput } from "@mantine/core";
import { type ContextMenuItemOptions, useContextMenu } from "mantine-contextmenu";
import { type ReactNode, useMemo, useState } from "react";
import { iconChevronLeft, iconPin, iconPinOff, iconPlus, iconSearch } from "~/shared/assets/icons";
import { matchesAny } from "~/shared/lib/text";
import { ActionButton } from "~/shared/ui/controls/ActionButton";
import { Entry } from "~/shared/ui/controls/Entry";
import { Icon } from "~/shared/ui/icon/Icon";
import { ContentPane } from "~/shared/ui/layout/ContentPane";
import classes from "~/shared/ui/table-list/table-list.module.scss";
import type { TableEntry } from "./entries";

export interface TablesPaneProps {
	icon?: string;
	tables: TableEntry[];
	/** Tables kept at the top, by name. */
	pinned: string[];
	onTogglePin: (table: string) => void;
	activeTable?: string;
	/** Shown when no table matches, such as "No tables found". */
	emptyText: string;
	/** Under the list. */
	extraSection?: ReactNode;
	/** How a table is made here, when one can be. */
	newTable?: { label: string; onClick: () => void };
	/** Hides the list, when it can be hidden. */
	onClose?: () => void;
	closeDisabled?: boolean;
	onTableSelect: (table: string) => void;
	/** What a table's menu offers above Pin. */
	onTableContextMenu?: (table: string) => ContextMenuItemOptions[];
	/** What it offers below Pin. */
	onTableActions?: (table: string) => ContextMenuItemOptions[];
}

/** The tables a search finds: pinned ones first, then by what they are. */
function listed(tables: TableEntry[], pinned: string[], search: string): TableEntry[] {
	const found = search.trim() ? tables.filter(({ name }) => matchesAny(search, name)) : tables;
	const unpinned = ({ name }: TableEntry) => Number(!pinned.includes(name));
	return found.toSorted((a, b) => unpinned(a) - unpinned(b) || a.order - b.order);
}

/**
 * The tables a view works on, searched, pinned and opened, each with a menu.
 * The view says which tables there are and what can be done with them.
 */
export function TablesPane(props: TablesPaneProps) {
	const { tables, pinned, newTable, onClose, extraSection } = props;
	const [search, setSearch] = useState("");
	const { showContextMenu } = useContextMenu();
	const shown = useMemo(() => listed(tables, pinned, search), [tables, pinned, search]);

	const menu = (table: string) =>
		showContextMenu([
			...(props.onTableContextMenu?.(table) ?? []),
			{ key: "pinning" },
			{
				key: "pin",
				title: pinned.includes(table) ? "Unpin table" : "Pin table",
				icon: <Icon path={pinned.includes(table) ? iconPinOff : iconPin} />,
				onClick: () => props.onTogglePin(table),
			},
			...(props.onTableActions?.(table) ?? []),
		]);

	return (
		<ContentPane
			title="Tables"
			icon={props.icon}
			flex="none"
			infoSection={
				tables.length > 0 && (
					<Badge
						bg="var(--mantine-color-body)"
						radius="sm"
						c="inherit"
					>
						{tables.length}
					</Badge>
				)
			}
			rightSection={
				<>
					{onClose && (
						<ActionButton
							label="Hide tables"
							disabled={props.closeDisabled}
							onClick={onClose}
						>
							<Icon path={iconChevronLeft} />
						</ActionButton>
					)}
					{newTable && (
						<ActionButton
							label={newTable.label}
							onClick={newTable.onClick}
						>
							<Icon path={iconPlus} />
						</ActionButton>
					)}
				</>
			}
		>
			<Stack
				gap={0}
				justify="space-between"
				className={classes.list}
			>
				<ScrollArea classNames={{ viewport: classes.scroller }}>
					<Stack
						gap="xs"
						pb="md"
					>
						{tables.length > 0 && (
							<TextInput
								autoFocus
								variant="unstyled"
								placeholder="Search tables..."
								leftSection={<Icon path={iconSearch} />}
								value={search}
								onChange={(event) => setSearch(event.currentTarget.value)}
							/>
						)}
						{shown.length === 0 && (
							<Text
								c="obsidian"
								ta="center"
								mt="lg"
							>
								{props.emptyText}
							</Text>
						)}
						{shown.map(({ name, icon, description }) => (
							<Entry
								key={name}
								isActive={props.activeTable === name}
								onClick={() => props.onTableSelect(name)}
								onContextMenu={menu(name)}
								leftSection={<Icon path={icon} />}
								rightSection={
									pinned.includes(name) && (
										<Icon
											title="Pinned table"
											path={iconPin}
											size="sm"
										/>
									)
								}
							>
								<Text
									inherit
									truncate
									title={description}
								>
									{name}
								</Text>
							</Entry>
						))}
					</Stack>
				</ScrollArea>
				{extraSection && (
					<Stack gap="xs">
						<Divider />
						{extraSection}
					</Stack>
				)}
			</Stack>
		</ContentPane>
	);
}
