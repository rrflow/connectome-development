import { json } from "@codemirror/lang-json";
import { Prec } from "@codemirror/state";
import { keymap } from "@codemirror/view";
import { Badge, Group, Text, Tooltip } from "@mantine/core";
import { useMemo } from "react";
import { type HtmlPortalNode, OutPortal } from "react-reverse-portal";
import { ActionButton } from "~/components/ActionButton";
import { CodeEditor } from "~/components/CodeEditor";
import { Icon } from "~/components/Icon";
import { ContentPane } from "~/components/Pane";
import { useDebouncedFunction } from "~/hooks/state/debounce";
import { useStable } from "~/hooks/state/stable";
import { parseParameters } from "~/rrflow/client/query-parameters";
import { iconClose, iconDollar, iconReset } from "~/shared/assets/icons";
import { useConfigStore } from "~/shell/stores/config";
import { useActiveTab, useQueryWorkspace } from "../hooks/useQueryWorkspace";

export interface VariablesPaneProps {
	switchPortal?: HtmlPortalNode<any>;
	corners?: string;
	lineNumbers: boolean;
	closeVariables: () => void;
}

/**
 * The values the script's `$name` parameters stand for, as one JSON object.
 * Each query is sent the ones it names; the engine says which types it takes.
 */
export function VariablesPane({
	switchPortal,
	corners,
	lineNumbers,
	closeVariables,
}: VariablesPaneProps) {
	const { updateQueryTab } = useConfigStore.getState();
	const workspace = useQueryWorkspace();
	const activeTab = useActiveTab();
	const parsed = useMemo(() => parseParameters(activeTab?.variables ?? ""), [activeTab]);

	const setVariables = useDebouncedFunction((content: string | undefined) => {
		if (!activeTab) return;
		updateQueryTab(workspace.connection, { id: activeTab.id, variables: content || "" });
	}, 50);

	const clearVariables = useStable(() => setVariables("{}"));

	const extensions = useMemo(
		() => [
			json(),
			// Mod-Enter runs through the window's "Run query" command, wherever focus is;
			// here it only stops the base keymap inserting a blank line.
			Prec.highest(keymap.of([{ key: "Mod-Enter", run: () => true }])),
		],
		[],
	);

	return (
		<ContentPane
			title="Variables"
			icon={iconDollar}
			radius={corners}
			rightSection={
				switchPortal ? (
					<OutPortal node={switchPortal} />
				) : (
					<Group gap="xs">
						{parsed.ok ? (
							<Badge
								variant="light"
								color="slate"
							>
								{Object.keys(parsed.parameters).length} sent with each run
							</Badge>
						) : (
							<Tooltip
								label={parsed.error}
								multiline
								maw={320}
							>
								<Badge
									color="red"
									variant="light"
								>
									Not sent: cannot be read
								</Badge>
							</Tooltip>
						)}
						<ActionButton
							color="obsidian"
							onClick={clearVariables}
							label="Clear variables"
						>
							<Icon path={iconReset} />
						</ActionButton>
						<ActionButton
							color="obsidian"
							onClick={closeVariables}
							label="Close panel"
						>
							<Icon path={iconClose} />
						</ActionButton>
					</Group>
				)
			}
		>
			<CodeEditor
				value={activeTab?.variables || ""}
				onChange={setVariables}
				lineNumbers={lineNumbers}
				extensions={extensions}
			/>
			{!parsed.ok && (
				<Text
					fz="xs"
					c="red"
					px="sm"
					pb="xs"
				>
					The variables cannot be read, so nothing will run: {parsed.error}
				</Text>
			)}
			<Text
				fz="xs"
				c="slate"
				px="sm"
				pb="xs"
			>
				One JSON object; each name is a parameter a query writes as $name. A whole number is
				sent unsigned when zero or more and as an integer when negative; write{" "}
				{'{ "type": "integer", "value": 5 }'} to choose the type yourself.
			</Text>
		</ContentPane>
	);
}
