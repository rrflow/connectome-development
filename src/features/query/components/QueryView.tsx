import type { SelectionRange } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { Box } from "@mantine/core";
import { useState } from "react";
import { Panel, PanelGroup } from "react-resizable-panels";
import { useEventSubscription } from "~/shared/ui/hooks/event-bus";
import { useFillHeight } from "~/shared/ui/hooks/useFillHeight";
import { usePanelMinSize } from "~/shared/ui/hooks/usePanelMinSize";
import { PanelDragger } from "~/shared/ui/layout/ContentPane";
import type { QueryTab } from "~/shell/config/model/queries";
import { useSetting } from "~/shell/config/useSetting";
import { SetQueryEvent } from "~/shell/intents/events";
import { useIntent } from "~/shell/intents/useIntent";
import { useConfigStore } from "~/shell/stores/config";
import {
	type QueryWorkspace,
	QueryWorkspaceContext,
	useActiveTab,
	useQueryWorkspace,
	useWorkspaceConnection,
} from "../hooks/useQueryWorkspace";
import { useStarterTabs } from "../hooks/useStarterTabs";
import { setEditorText } from "../services/editor-text";
import { executeTab } from "../services/execute";
import { HistoryDrawer } from "./HistoryDrawer";
import { QueryPane } from "./QueryPane";
import { ResultPane } from "./results/ResultPane";
import { type SavedDraft, SaveQueryModal } from "./SaveQueryModal";
import { SavesDrawer } from "./SavesDrawer";
import { TabsPane } from "./TabsPane";
import { VariablesPane } from "./VariablesPane";

/** The narrowest the list of queries may be, and the lowest a result, in pixels. */
const LIST_WIDTH = 275;
const RESULT_HEIGHT = 48;

/** The Query view over the workspace it is given. */
export function QueryView({ workspace }: { workspace: QueryWorkspace }) {
	return (
		<QueryWorkspaceContext.Provider value={workspace}>
			<QueryConsole />
		</QueryWorkspaceContext.Provider>
	);
}

/** One tab at work: its script, its variables when they are shown, and its results. */
function Work(props: {
	tab: QueryTab;
	editor: EditorView | undefined;
	onEditor: (editor: EditorView) => void;
	onSave: () => void;
}) {
	const { tab, editor, onEditor, onSave } = props;
	const workspace = useQueryWorkspace();
	const [selection, setSelection] = useState<SelectionRange>();
	const [direction] = useSetting("appearance", "queryOrientation");
	const [lineNumbers] = useSetting("appearance", "queryLineNumbers");
	const [runsSelection] = useSetting("behavior", "querySelectionExecution");
	const [resultHeight, frame] = usePanelMinSize(RESULT_HEIGHT, "height");
	const beside = direction === "horizontal";

	const showVariables = (shown: boolean) =>
		useConfigStore
			.getState()
			.updateQueryTab(workspace.connection, { id: tab.id, showVariables: shown });
	const run = () => {
		if (editor) void executeTab(workspace, tab, editor, runsSelection);
	};

	useIntent("toggle-variables", () => showVariables(!tab.showVariables));
	useIntent("run-query", run);

	return (
		<Box
			h="100%"
			ref={frame}
		>
			<PanelGroup direction={direction}>
				<Panel minSize={15}>
					<PanelGroup direction={beside ? "vertical" : "horizontal"}>
						<Panel
							id="query"
							order={0}
							minSize={35}
						>
							<QueryPane
								activeTab={tab}
								editor={editor}
								selection={selection}
								showVariables={tab.showVariables}
								lineNumbers={lineNumbers}
								onShowVariables={showVariables}
								onSaveQuery={onSave}
								onSelectionChange={setSelection}
								onEditorMounted={onEditor}
							/>
						</Panel>
						{tab.showVariables && (
							<>
								<PanelDragger />
								<Panel
									id="variables"
									order={1}
									defaultSize={40}
									minSize={35}
								>
									<VariablesPane
										activeTab={tab}
										lineNumbers={lineNumbers}
										onClose={() => showVariables(false)}
									/>
								</Panel>
							</>
						)}
					</PanelGroup>
				</Panel>
				<PanelDragger />
				<Panel
					defaultSize={50}
					minSize={beside ? 35 : resultHeight}
				>
					<ResultPane
						activeTab={tab}
						runsSelection={runsSelection && selection !== undefined}
						onRun={run}
					/>
				</Panel>
			</PanelGroup>
		</Box>
	);
}

function QueryConsole() {
	useStarterTabs();
	const listed = useWorkspaceConnection((entry) => entry?.queryTabList);
	const tab = useActiveTab();
	const [editor, setEditor] = useState<EditorView>();
	const [drawer, setDrawer] = useState<"history" | "saved">();
	const [saving, setSaving] = useState<SavedDraft>();
	const [fill, height] = useFillHeight<HTMLDivElement>();
	const [listWidth, frame] = usePanelMinSize(LIST_WIDTH);
	const close = () => setDrawer(undefined);

	// What the editor holds now: the tab's own copy is written a moment later,
	// and a file tab keeps its path there and not its script.
	const save = () => {
		if (tab) {
			setSaving({
				name: tab.name ?? "",
				query: editor?.state.doc.toString() ?? "",
				tags: [],
			});
		}
	};
	const replace = (query: string) => {
		close();
		if (editor) setEditorText(editor, query);
	};

	useIntent("open-saved-queries", () => setDrawer("saved"));
	useIntent("open-query-history", () => setDrawer("history"));
	useIntent("save-query", save);
	useEventSubscription(SetQueryEvent, replace);

	return (
		<Box
			ref={fill}
			h={height}
		>
			<Box
				h="100%"
				ref={frame}
			>
				{/* Hidden for the one frame in which the least width is not yet measured. */}
				<PanelGroup
					direction="horizontal"
					style={{ opacity: listWidth === 0 ? 0 : 1 }}
				>
					{listed && (
						<>
							<Panel
								id="tabs"
								order={1}
								defaultSize={listWidth}
								minSize={listWidth}
								maxSize={35}
							>
								<TabsPane
									onHistory={() => setDrawer("history")}
									onSaved={() => setDrawer("saved")}
								/>
							</Panel>
							<PanelDragger />
						</>
					)}
					<Panel
						id="content"
						order={2}
					>
						{tab && (
							<Work
								tab={tab}
								editor={editor}
								onEditor={setEditor}
								onSave={save}
							/>
						)}
					</Panel>
				</PanelGroup>
			</Box>
			<HistoryDrawer
				opened={drawer === "history"}
				onClose={close}
				onReplace={replace}
			/>
			<SavesDrawer
				opened={drawer === "saved"}
				onClose={close}
				onReplace={replace}
				onSaveQuery={save}
				onEditQuery={setSaving}
			/>
			<SaveQueryModal
				draft={saving}
				onClose={() => setSaving(undefined)}
			/>
		</Box>
	);
}
