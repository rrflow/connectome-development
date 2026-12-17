import { Box, Collapse, Group, Stack, Text, UnstyledButton } from "@mantine/core";
import { type RefObject, useState } from "react";
import type { RrdOperation, RrdOperationFamily } from "~/rrflow/runtime";
import { iconChevronDown, iconChevronRight } from "~/shared/assets/icons";
import { Icon } from "~/shared/ui/icon/Icon";
import { Label } from "~/shared/ui/text/Label";
import classes from "./style.module.scss";

/** One catalogue family and its operations, in the catalogue's order. */
export interface FamilyGroup {
	family: RrdOperationFamily;
	operations: RrdOperation[];
}

export interface TopicListProps {
	/** The list's own scroll box, which keeps the active topic in view. */
	listRef: RefObject<HTMLDivElement>;
	groups: FamilyGroup[];
	/** The operation whose article is on screen. */
	active: string | null;
	onJump: (operation: string) => void;
}

/**
 * The API reference's topic list: each family folds and unfolds, and a
 * family stays open while the reader is in one of its topics. The list fades
 * at its top once it has scrolled.
 */
export function TopicList({ listRef, groups, active, onJump }: TopicListProps) {
	// Families the reader folded.
	const [folded, setFolded] = useState<ReadonlySet<string>>(() => new Set());
	const fold = (family: string) =>
		setFolded((current) => {
			const next = new Set(current);
			if (!next.delete(family)) next.add(family);
			return next;
		});
	const [scrolled, setScrolled] = useState(false);
	return (
		<Box
			ref={listRef}
			component="nav"
			aria-label="API topics"
			w={260}
			miw={260}
			className={classes.apiTopics}
			data-scrolled={scrolled || undefined}
			onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 0)}
		>
			<Stack gap="md">
				{groups.map(({ family, operations: members }) => {
					// A family stays open while the reader is in one of its topics.
					const holdsActive = members.some((operation) => operation.operation === active);
					const open = holdsActive || !folded.has(family.family);
					return (
						<Box key={family.family}>
							<UnstyledButton
								onClick={() => fold(family.family)}
								aria-expanded={open}
								disabled={holdsActive}
								className={classes.apiFamily}
								title={
									holdsActive
										? "Open while you read one of its topics"
										: open
											? `Fold ${family.title}`
											: `Unfold ${family.title}`
								}
							>
								<Group
									gap={4}
									wrap="nowrap"
								>
									<Icon
										path={open ? iconChevronDown : iconChevronRight}
										size="sm"
									/>
									<Label>{family.title}</Label>
									<Text
										fz="xs"
										c="slate"
									>
										{members.length}
									</Text>
								</Group>
							</UnstyledButton>
							<Collapse in={open}>
								<Stack gap={2}>
									{members.map((operation) => (
										<UnstyledButton
											key={operation.operation}
											onClick={() => onJump(operation.operation)}
											className={classes.apiTopic}
											data-topic={operation.operation}
											data-active={
												active === operation.operation || undefined
											}
											aria-current={
												active === operation.operation ? "true" : undefined
											}
											title={`${operation.summary} (${operation.operation})`}
										>
											<Text
												fz="sm"
												truncate
											>
												{operation.summary}
											</Text>
										</UnstyledButton>
									))}
								</Stack>
							</Collapse>
						</Box>
					);
				})}
			</Stack>
		</Box>
	);
}
