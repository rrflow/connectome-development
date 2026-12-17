import { Badge, Divider, ScrollArea, Stack, Text, TextInput } from "@mantine/core";
import { useInputState } from "@mantine/hooks";
import { type ContextMenuItemOptions, useContextMenu } from "mantine-contextmenu";
import { type ReactNode, useMemo } from "react";
import { iconChevronLeft, iconPin, iconPinOff, iconPlus, iconSearch } from "~/shared/assets/icons";
import { matchesAny } from "~/shared/lib/text";
import { ActionButton } from "~/shared/ui/controls/ActionButton";
import { Entry } from "~/shared/ui/controls/Entry";
import { Icon } from "~/shared/ui/icon/Icon";
import { ContentPane } from "~/shared/ui/layout/ContentPane";
import { Spacer } from "~/shared/ui/layout/Spacer";
import classes from "./style.module.scss";

/** One table in the list. */
export interface TableEntry {
	name: string;
	/** The icon for the table's kind. */
	icon: string;
	/** Where its kind sorts: lower first. */
	order: number;
	/** A second line, such as the table's model. */
	description?: string;
}

export interface TablesPaneProps {
	icon?: string;
	tables: TableEntry[];
	/** Tables kept at the top, by name. */
	pinned: string[];
	onTogglePin: (table: string) => void;
	activeTable?: string | undefined;
	/** Shown when no table matches, such as "No tables found". */
	emptyText: string;
	/** Whether the list can be searched. */
	searchable?: boolean;
	closeDisabled?: boolean;
	extraSection?: ReactNode;
	/** The new-table action, when there is one. */
	newTable?: { label: string; disabled?: boolean; onClick: () => void };
	onClose?: () => void;
	onTableSelect: (table: string) => void;
	/** Menu items for a table, above Pin; the caller adds its own after a divider. */
	onTableContextMenu?: (table: string) => ContextMenuItemOptions[];
	/** Menu items for a table, below Pin. */
	onTableActions?: (table: string) => ContextMenuItemOptions[];
}

/**
 * The tables a view works on: searchable, pinned ones first, then by kind,
 * each with its kind's icon and a menu. The caller says what the tables are
 * and what can be done with them.
 */
export function TablesPane({
	icon,
	tables,
	pinned,
	onTogglePin,
	activeTable,
	emptyText,
	searchable = true,
	closeDisabled,
	extraSection,
	newTable,
	onClose,
	onTableSelect,
	onTableContextMenu,
	onTableActions,
}: TablesPaneProps) {
	const [search, setSearch] = useInputState("");
	const { showContextMenu } = useContextMenu();

	const filtered = useMemo(() => {
		const needle = search.toLowerCase();
		const matching = search ? tables.filter((table) => matchesAny(needle, table.name)) : tables;
		const rank = (table: TableEntry) => table.order - (pinned.includes(table.name) ? 999 : 0);
		return [...matching].sort((a, b) => rank(a) - rank(b));
	}, [pinned, tables, search]);

	return (
		<ContentPane
			title="Tables"
			icon={icon}
			style={{ flexShrink: 0 }}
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
							disabled={closeDisabled}
							onClick={onClose}
						>
							<Icon path={iconChevronLeft} />
						</ActionButton>
					)}
					{newTable && (
						<ActionButton
							label={newTable.label}
							onClick={newTable.onClick}
							disabled={newTable.disabled}
						>
							<Icon path={iconPlus} />
						</ActionButton>
					)}
				</>
			}
		>
			<Stack
				pos="absolute"
				top={0}
				left={12}
				right={12}
				bottom={12}
				gap={0}
			>
				<ScrollArea classNames={{ viewport: classes.scroller }}>
					<Stack
						gap="xs"
						pb="md"
					>
						{searchable && tables.length > 0 && (
							<TextInput
								placeholder="Search tables..."
								leftSection={<Icon path={iconSearch} />}
								value={search}
								spellCheck={false}
								onChange={setSearch}
								variant="unstyled"
								autoFocus
							/>
						)}

						{filtered.length === 0 && (
							<Text
								c="obsidian"
								ta="center"
								mt="lg"
							>
								{emptyText}
							</Text>
						)}

						{filtered.map((table) => {
							const isPinned = pinned.includes(table.name);
							const after = onTableActions?.(table.name) ?? [];
							return (
								<Entry
									key={table.name}
									isActive={activeTable === table.name}
									onClick={() => onTableSelect(table.name)}
									onContextMenu={showContextMenu([
										...(onTableContextMenu?.(table.name) ?? []),
										{ key: "divider-1" },
										{
											key: "pin",
											title: isPinned ? "Unpin table" : "Pin table",
											icon: <Icon path={isPinned ? iconPinOff : iconPin} />,
											onClick: () => onTogglePin(table.name),
										},
										...after,
									])}
									leftSection={<Icon path={table.icon} />}
									rightSection={
										isPinned && (
											<Icon
												title="Pinned table"
												path={iconPin}
												size="sm"
											/>
										)
									}
								>
									<Text
										title={table.description}
										style={{ textOverflow: "ellipsis", overflow: "hidden" }}
									>
										{table.name}
									</Text>
								</Entry>
							);
						})}
					</Stack>
				</ScrollArea>
				{extraSection && (
					<>
						<Spacer />
						<Divider mb="xs" />
						{extraSection}
					</>
				)}
			</Stack>
		</ContentPane>
	);
}
