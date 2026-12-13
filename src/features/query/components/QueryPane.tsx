import { historyField } from "@codemirror/commands";
import { EditorState, Prec, type SelectionRange } from "@codemirror/state";
import { type EditorView, keymap, scrollPastEnd } from "@codemirror/view";
import { Button, Group, HoverCard, Paper, rem, Text, ThemeIcon, Transition } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { trim } from "radash";
import { useMemo, useRef, useState } from "react";
import { type HtmlPortalNode, OutPortal } from "react-reverse-portal";
import { ActionButton } from "~/components/ActionButton";
import { CodeEditor, StateSnapshot } from "~/components/CodeEditor";
import { Icon } from "~/components/Icon";
import { ContentPane } from "~/components/Pane";
import { Spacer } from "~/components/Spacer";
import { rrflowqlRecordLinks } from "~/editor/languages/records";
import {
	getScriptQueryRange,
	readScript,
	rrflowql,
	rrflowqlFieldCompletion,
	rrflowqlLinting,
	rrflowqlParameterCompletion,
	rrflowqlSourceCompletion,
} from "~/editor/rrflowql";
import { useSetting } from "~/hooks/app/config";
import { useIntent } from "~/hooks/app/routing";
import { useStable } from "~/hooks/state/stable";
import { useIsLight } from "~/hooks/ui/theme";
import { useInspector } from "~/providers/Inspector";
import {
	inferParameters,
	parseParameters,
	sourceKinds,
	sourceProperties,
} from "~/rrflow/client/query-parameters";
import { parseReference } from "~/rrflow/client/references";
import { schemaQueryKey } from "~/rrflow/client/schema-views";
import type { RrdSchemaView } from "~/rrflow/session";
import {
	iconAutoFix,
	iconChevronRight,
	iconDollar,
	iconServer,
	iconStar,
	iconText,
	iconWarning,
} from "~/shared/assets/icons";
import { MAX_HISTORY_QUERY_LENGTH } from "~/shared/config/constants";
import type { QueryTab } from "~/shared/types";
import { getSetting } from "~/shared/util/config/config";
import { dispatchIntent } from "~/shared/util/platform/intents";
import { useConfigStore } from "~/shell/stores/config";
import { useQueryStore } from "~/stores/query";
import { useQueryWorkspace, useWorkspaceConnection } from "../hooks/useQueryWorkspace";
import { useStoredParameterNames } from "../hooks/useStoredParameterNames";
import { formatScript } from "../services/format";
import { readQuery, writeQuery } from "../services/strategy";

/** The Editors preferences, read each time a completion is asked for. */
const suggestKinds = () => getSetting("behavior", "tableSuggest");
const suggestParameters = () => getSetting("behavior", "variableSuggest");

const SERIALIZE = {
	history: historyField,
};

export interface QueryPaneProps {
	activeTab: QueryTab;
	editor: EditorView;
	showVariables: boolean;
	switchPortal?: HtmlPortalNode<any>;
	selection: SelectionRange | undefined;
	lineNumbers: boolean;
	corners?: string;
	setShowVariables: (show: boolean) => void;
	onSaveQuery: () => void;
	onSelectionChange: (value: SelectionRange | undefined) => void;
	onEditorMounted: (editor: EditorView) => void;
}

export function QueryPane({
	activeTab,
	editor,
	showVariables,
	selection,
	switchPortal,
	setShowVariables,
	lineNumbers,
	corners,
	onSaveQuery,
	onSelectionChange,
	onEditorMounted,
}: QueryPaneProps) {
	const isLight = useIsLight();
	const { updateQueryTab, updateConnection } = useConfigStore.getState();
	const { updateQueryState, setQueryValid } = useQueryStore.getState();
	const workspace = useQueryWorkspace();
	const { connection, schema } = workspace;
	const queryTabList = useWorkspaceConnection((c) => c?.queryTabList);
	const queryStateMap = useQueryStore((s) => s.queryState);
	const saveTasks = useRef<Map<string, any>>(new Map());
	const [executionHidden, setExecutionHidden] = useState(false);
	const [allowSelectionExecution] = useSetting("behavior", "querySelectionExecution");
	const [showSelectionExecutionWarning] = useSetting(
		"behavior",
		"querySelectionExecutionWarning",
	);

	// Retrieve a cached editor state, or compute when missing
	const queryState = useMemo(() => {
		const cache = queryStateMap[activeTab.id];

		if (cache) {
			return cache;
		}

		const state = EditorState.create().toJSON(SERIALIZE) as StateSnapshot;

		Promise.resolve(readQuery(activeTab)).then((query) => {
			updateQueryState(activeTab.id, EditorState.create({ doc: query }).toJSON(SERIALIZE));
		});

		return state;
	}, [queryStateMap, activeTab, updateQueryState]);

	// Cache the editor state and schedule query writing
	const updateState = useStable((query: string, snapshot: StateSnapshot, state: EditorState) => {
		const id = activeTab.id;
		const task = saveTasks.current.get(id);
		const selection = state.selection.main;
		const range = selection.empty ? undefined : selection;

		onSelectionChange(range);
		updateQueryState(activeTab.id, snapshot);
		clearTimeout(task);

		const newTask = setTimeout(() => {
			saveTasks.current.delete(id);
			writeQuery(connection, activeTab, query);
		}, 500);

		saveTasks.current.set(id, newTask);
	});

	const openQueryList = useStable(() => {
		updateConnection({
			id: connection,
			queryTabList: true,
		});
	});

	// Whitespace only, so formatting never fails; a query with a note inside is left as written.
	const handleFormat = useStable(() => {
		if (editor) formatScript(editor, hasSelection ? selection : undefined);
	});

	const toggleVariables = useStable(() => {
		setShowVariables(!showVariables);
	});

	// Adds every $name the script uses that Variables lacks, as null, keeping the rest.
	const inferVariables = useStable(() => {
		const script = readScript(editor.state.doc.toString()).masked;
		const variables = inferParameters(activeTab.variables, script);
		setShowVariables(true);
		if (variables !== null) updateQueryTab(connection, { id: activeTab.id, variables });
	});

	const stored = useStoredParameterNames(workspace.client, workspace.sessionKey);
	const variableNames = useStable(() => {
		const parsed = parseParameters(activeTab.variables);
		const typed = parsed.ok ? Object.keys(parsed.parameters) : [];
		return [...new Set([...typed, ...stored])];
	});

	const kinds = useStable(() => sourceKinds(schema?.tables ?? []));

	// Property names come from the schema read, which the Explorer and designer share.
	const declarations = useQuery<RrdSchemaView>({
		queryKey: schemaQueryKey(workspace.sessionKey),
		queryFn: () => (workspace.client as NonNullable<typeof workspace.client>).schema(),
		enabled: Boolean(workspace.client),
		retry: false,
	});
	const fields = useMemo(
		() => sourceProperties(declarations.data?.tables ?? []),
		[declarations.data],
	);
	const readFields = useStable(() => fields);

	const openLink = useStable((link: string) => {
		const reference = parseReference(link);
		if (reference) useInspector.getState().inspect(reference);
	});

	const updateValid = useStable((status: string) => {
		setQueryValid(!status.length);
	});

	const hasSelection = selection?.empty === false;

	const extensions = useMemo(
		() => [
			rrflowql({ script: true }),
			rrflowqlLinting(updateValid, { script: true }),
			rrflowqlRecordLinks(openLink),
			rrflowqlSourceCompletion(kinds, suggestKinds),
			rrflowqlParameterCompletion(variableNames, suggestParameters),
			rrflowqlFieldCompletion(readFields),
			// Mod-Enter runs through the window's "Run query" command, wherever focus is;
			// here it only stops the base keymap inserting a blank line.
			Prec.highest(
				keymap.of([
					{ key: "Mod-Enter", run: () => true },
					{
						key: "Mod-e",
						run: (view: EditorView) => {
							const range = getScriptQueryRange(view, view.state.selection.main.head);
							if (range)
								view.dispatch({ selection: { anchor: range[0], head: range[1] } });
							return true;
						},
					},
				]),
			),
			scrollPastEnd(),
		],
		// Every callback here is stable (useStable), so the extensions are built once.
		[],
	);

	useIntent("format-query", handleFormat);
	useIntent("infer-variables", inferVariables);

	return (
		<ContentPane
			title={activeTab.name || "Query"}
			icon={iconServer}
			radius={corners}
			leftSection={
				!queryTabList && (
					<ActionButton
						label="Reveal queries"
						mr="sm"
						color="slate"
						variant="light"
						onClick={openQueryList}
					>
						<Icon path={iconChevronRight} />
					</ActionButton>
				)
			}
			infoSection={
				activeTab.type === "file" && (
					<Text
						c="slate"
						truncate
					>
						{trim(activeTab.query, "\\\\?")}
					</Text>
				)
			}
			rightSection={
				switchPortal ? (
					<OutPortal node={switchPortal} />
				) : (
					<Group
						gap="sm"
						style={{ flexShrink: 0 }}
					>
						{Array.isArray(queryState.doc as any) &&
							(queryState.doc as any).length > MAX_HISTORY_QUERY_LENGTH && (
								<HoverCard position="bottom">
									<HoverCard.Target>
										<ThemeIcon
											radius="xs"
											variant="light"
											color="orange"
										>
											<Icon path={iconWarning} />
										</ThemeIcon>
									</HoverCard.Target>
									<HoverCard.Dropdown maw={225}>
										This query exceeds the maximum length to be saved in the
										query history.
									</HoverCard.Dropdown>
								</HoverCard>
							)}

						<ActionButton
							variant="light"
							label="Save query"
							onClick={onSaveQuery}
						>
							<Icon path={iconStar} />
						</ActionButton>

						<ActionButton
							variant="light"
							label={`Format ${hasSelection ? "selection" : "query"}`}
							onClick={handleFormat}
						>
							<Icon path={iconText} />
						</ActionButton>

						<ActionButton
							variant="light"
							label="Infer variables from query"
							description="Automatically add missing variables."
							onClick={inferVariables}
						>
							<Icon path={iconAutoFix} />
						</ActionButton>

						<ActionButton
							variant="light"
							label={showVariables ? "Hide variables" : "Show variables"}
							onClick={toggleVariables}
						>
							<Icon path={iconDollar} />
						</ActionButton>
					</Group>
				)
			}
		>
			<CodeEditor
				state={queryState as unknown as StateSnapshot | undefined}
				onChange={updateState}
				onMount={onEditorMounted}
				lineNumbers={lineNumbers}
				serialize={SERIALIZE}
				extensions={extensions}
				mb={-9}
				autoCollapseDepth={0}
			/>
			<Transition
				transition="slide-up"
				mounted={
					showSelectionExecutionWarning &&
					allowSelectionExecution &&
					hasSelection &&
					!executionHidden
				}
			>
				{(style) => (
					<Paper
						p="xs"
						pl="md"
						bg={
							isLight
								? "var(--mantine-color-slate-1)"
								: "var(--mantine-color-slate-6)"
						}
						style={{
							...style,
							position: "absolute",
							bottom: rem(12),
							left: rem(12),
							right: rem(12),
							zIndex: 1,
						}}
					>
						<Group>
							<Icon path={iconWarning} />
							<Text>Only the highlighted selection will execute</Text>
							<Spacer />
							<Button
								size="compact-sm"
								variant="subtle"
								color="violet"
								onClick={() => setExecutionHidden(true)}
							>
								Hide Temporarily
							</Button>
							<Button
								size="compact-sm"
								variant="subtle"
								color="violet"
								onClick={() => {
									dispatchIntent("open-settings", {
										tab: "preferences",
										section: "query-selection-execution",
									});
								}}
							>
								Configure
							</Button>
						</Group>
					</Paper>
				)}
			</Transition>
		</ContentPane>
	);
}
