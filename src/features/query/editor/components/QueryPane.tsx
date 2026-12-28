import type { SelectionRange } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { Alert, Button, Group, Paper, Text, Transition } from "@mantine/core";
import { useState } from "react";
import { readScript } from "~/editor/rrflowql";
import { inferParameters } from "~/rrflow/client/query-parameters";
import {
	iconAutoFix,
	iconChevronRight,
	iconDollar,
	iconServer,
	iconStar,
	iconText,
	iconWarning,
} from "~/shared/assets/icons";
import { ActionButton } from "~/shared/ui/controls/ActionButton";
import { CodeEditor } from "~/shared/ui/editor/CodeEditor";
import { Icon } from "~/shared/ui/icon/Icon";
import { ContentPane } from "~/shared/ui/layout/ContentPane";
import { Spacer } from "~/shared/ui/layout/Spacer";
import type { QueryTab } from "~/shell/config/model/queries";
import { useSetting } from "~/shell/config/useSetting";
import { dispatchIntent } from "~/shell/intents/intents";
import { useIntent } from "~/shell/intents/useIntent";
import { useConfigStore } from "~/shell/stores/config";
import { KEPT, useDraft } from "../hooks/useDraft";
import { useQueryWorkspace, useWorkspaceConnection } from "../hooks/useQueryWorkspace";
import { useScriptLanguage } from "../hooks/useScriptLanguage";
import { formatScript } from "../services/format";
import { QueryHistoryWarning } from "./QueryHistoryWarning";

/** Says that only what is selected will run, until it is hidden or turned off. */
function SelectionNotice({ shown }: { shown: boolean }) {
	const [hidden, setHidden] = useState(false);
	const configure = () =>
		dispatchIntent("open-settings", {
			tab: "preferences",
			section: "query-selection-execution",
		});
	return (
		<Transition
			transition="slide-up"
			mounted={shown && !hidden}
		>
			{(style) => (
				<Paper
					withBorder
					p="xs"
					pl="md"
					pos="absolute"
					bottom={12}
					left={12}
					right={12}
					style={{ ...style, zIndex: 1 }}
				>
					<Group>
						<Icon path={iconWarning} />
						<Text>Only the highlighted selection will execute</Text>
						<Spacer />
						<Button
							size="compact-sm"
							variant="subtle"
							onClick={() => setHidden(true)}
						>
							Hide Temporarily
						</Button>
						<Button
							size="compact-sm"
							variant="subtle"
							onClick={configure}
						>
							Configure
						</Button>
					</Group>
				</Paper>
			)}
		</Transition>
	);
}

export interface QueryPaneProps {
	activeTab: QueryTab;
	editor: EditorView | undefined;
	selection: SelectionRange | undefined;
	showVariables: boolean;
	lineNumbers: boolean;
	onShowVariables: (show: boolean) => void;
	onSaveQuery: () => void;
	onSelectionChange: (selection: SelectionRange | undefined) => void;
	onEditorMounted: (editor: EditorView) => void;
}

/** The script of the open tab, and what can be done with it before it runs. */
export function QueryPane(props: QueryPaneProps) {
	const { activeTab, editor, selection, showVariables, onShowVariables } = props;
	const { updateQueryTab, updateConnection } = useConfigStore.getState();
	const { connection } = useQueryWorkspace();
	const listed = useWorkspaceConnection((entry) => entry?.queryTabList);
	const [runsSelection] = useSetting("behavior", "querySelectionExecution");
	const [warnsOfSelection] = useSetting("behavior", "querySelectionExecutionWarning");
	const draft = useDraft(activeTab);
	/** A file tab keeps its file's path as its query, in the form Windows gives a long one. */
	const filePath = activeTab.query.replace(/^\\\\\?\\/, "");
	const language = useScriptLanguage(activeTab.variables);

	// Whitespace only, so it never fails; a query with a note inside is left as written.
	const format = () => {
		if (editor) formatScript(editor, selection);
	};

	// Adds every $name the script uses that Variables lacks, as null, keeping the rest.
	const infer = () => {
		if (!editor) return;
		const script = readScript(editor.state.doc.toString()).masked;
		const variables = inferParameters(activeTab.variables, script);
		onShowVariables(true);
		if (variables !== null) updateQueryTab(connection, { id: activeTab.id, variables });
	};

	useIntent("format-query", format);
	useIntent("infer-variables", infer);

	const actions = [
		{ label: "Save query", icon: iconStar, run: props.onSaveQuery },
		{ label: `Format ${selection ? "selection" : "query"}`, icon: iconText, run: format },
		{
			label: "Infer variables from query",
			description: "Automatically add missing variables.",
			icon: iconAutoFix,
			run: infer,
		},
		{
			label: showVariables ? "Hide variables" : "Show variables",
			icon: iconDollar,
			run: () => onShowVariables(!showVariables),
		},
	];

	return (
		<ContentPane
			title={activeTab.name || "Query"}
			icon={iconServer}
			leftSection={
				!listed && (
					<ActionButton
						label="Reveal queries"
						mr="sm"
						variant="light"
						onClick={() => updateConnection({ id: connection, queryTabList: true })}
					>
						<Icon path={iconChevronRight} />
					</ActionButton>
				)
			}
			infoSection={
				// A file tab keeps the path of its file where others keep the script.
				activeTab.type === "file" && (
					<Text
						c="slate"
						truncate
					>
						{filePath}
					</Text>
				)
			}
			rightSection={
				<Group
					gap="sm"
					wrap="nowrap"
				>
					<QueryHistoryWarning
						snapshot={draft.state}
						allowSelection={runsSelection}
					/>
					{actions.map(({ label, description, icon, run }) => (
						<ActionButton
							key={icon}
							variant="light"
							label={label}
							description={description}
							onClick={run}
						>
							<Icon path={icon} />
						</ActionButton>
					))}
				</Group>
			}
		>
			{draft.retry && (
				<Alert
					color="red"
					title="This file could not be read"
					mb="sm"
				>
					<Group justify="space-between">
						<Text size="sm">{filePath}</Text>
						<Button
							size="xs"
							onClick={() => void draft.retry?.()}
						>
							Read again
						</Button>
					</Group>
				</Alert>
			)}
			<CodeEditor
				state={draft.state}
				readOnly={draft.readOnly}
				onChange={(text, snapshot, state) => {
					const { main } = state.selection;
					props.onSelectionChange(main.empty ? undefined : main);
					draft.change(text, snapshot);
				}}
				onMount={props.onEditorMounted}
				lineNumbers={props.lineNumbers}
				fields={KEPT}
				extensions={language}
				mb={-9}
				autoCollapseDepth={0}
			/>
			<SelectionNotice shown={warnsOfSelection && runsSelection && selection !== undefined} />
		</ContentPane>
	);
}
