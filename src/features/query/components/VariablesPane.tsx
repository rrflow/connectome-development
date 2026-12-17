import { json } from "@codemirror/lang-json";
import { Prec } from "@codemirror/state";
import { keymap } from "@codemirror/view";
import { ActionIcon, Badge, Group, Text, Tooltip } from "@mantine/core";
import { useMemo } from "react";
import { ActionButton } from "~/components/ActionButton";
import { Icon } from "~/components/Icon";
import { ContentPane } from "~/components/Pane";
import { useDebouncedFunction } from "~/hooks/state/debounce";
import { parseParameters } from "~/rrflow/client/query-parameters";
import { iconClose, iconDollar, iconHelp, iconReset } from "~/shared/assets/icons";
import type { QueryTab } from "~/shared/types";
import { CodeEditor } from "~/shared/ui/editor/CodeEditor";
import { useConfigStore } from "~/shell/stores/config";
import { useQueryWorkspace } from "../hooks/useQueryWorkspace";

const LANGUAGE = [
	json(),
	// Runs through the window's "Run query" command, wherever the focus is; here
	// it only stops the base keymap inserting a blank line.
	Prec.highest(keymap.of([{ key: "Mod-Enter", run: () => true }])),
];

const HELP =
	'One JSON object; each name is a parameter a query writes as $name. A whole number is sent unsigned when zero or more and as an integer when negative; write { "type": "integer", "value": 5 } to choose the type yourself.';

export interface VariablesPaneProps {
	activeTab: QueryTab;
	lineNumbers: boolean;
	onClose: () => void;
}

/**
 * The values the script's `$name` parameters stand for, as one JSON object.
 * Each query is sent the ones it names; the engine says which types it takes.
 */
export function VariablesPane({ activeTab, lineNumbers, onClose }: VariablesPaneProps) {
	const { connection } = useQueryWorkspace();
	const { variables } = activeTab;
	const parsed = useMemo(() => parseParameters(variables), [variables]);
	const write = (id: string, text: string) =>
		useConfigStore.getState().updateQueryTab(connection, { id, variables: text });
	// With the tab it was typed in, which may not be the open one by then.
	const writeSoon = useDebouncedFunction(write, 50);

	return (
		<ContentPane
			title="Variables"
			icon={iconDollar}
			rightSection={
				<Group
					gap="xs"
					wrap="nowrap"
				>
					<Tooltip
						label={
							parsed.ok
								? "Sent with each run, to the queries that name them"
								: parsed.error
						}
						multiline
						maw={340}
					>
						<Badge color={parsed.ok ? "slate" : "red"}>
							{parsed.ok
								? `${Object.keys(parsed.parameters).length} sent`
								: "Not sent"}
						</Badge>
					</Tooltip>
					<Tooltip
						label={HELP}
						multiline
						maw={340}
					>
						<ActionIcon aria-label="How variables are written">
							<Icon path={iconHelp} />
						</ActionIcon>
					</Tooltip>
					<ActionButton
						label="Clear variables"
						onClick={() => write(activeTab.id, "{}")}
					>
						<Icon path={iconReset} />
					</ActionButton>
					<ActionButton
						label="Close panel"
						onClick={onClose}
					>
						<Icon path={iconClose} />
					</ActionButton>
				</Group>
			}
		>
			<CodeEditor
				value={variables}
				onChange={(text: string) => writeSoon(activeTab.id, text)}
				lineNumbers={lineNumbers}
				extensions={LANGUAGE}
			/>
			{!parsed.ok && (
				<Text
					fz="xs"
					c="red"
					px="sm"
					pb="xs"
					role="alert"
				>
					The variables cannot be read, so nothing will run: {parsed.error}
				</Text>
			)}
		</ContentPane>
	);
}
