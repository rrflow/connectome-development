import { HoverCard, ThemeIcon } from "@mantine/core";
import { memo } from "react";
import { iconWarning } from "~/shared/assets/icons";
import type { StateSnapshot } from "~/shared/ui/editor/useEditorView";
import { Icon } from "~/shared/ui/icon/Icon";
import { historyText, queriesToRun } from "../services/script";

interface Props {
	snapshot: StateSnapshot;
	allowSelection: boolean;
}

export const QueryHistoryWarning = memo(function QueryHistoryWarning({
	snapshot,
	allowSelection,
}: Props) {
	const ranges = allowSelection ? (snapshot.selection?.ranges ?? []) : [];
	if (historyText(queriesToRun(snapshot.doc, ranges)) !== null) return null;
	return (
		<HoverCard position="bottom">
			<HoverCard.Target>
				<ThemeIcon
					role="img"
					tabIndex={0}
					aria-label="Run exceeds query history limit"
					radius="xs"
					variant="light"
					color="orange"
				>
					<Icon path={iconWarning} />
				</ThemeIcon>
			</HoverCard.Target>
			<HoverCard.Dropdown maw={225}>
				This query exceeds the maximum length to be saved in the query history.
			</HoverCard.Dropdown>
		</HoverCard>
	);
});
