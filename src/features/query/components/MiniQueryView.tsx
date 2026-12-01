import type { SelectionRange } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { Box, Group, Image, noop, SegmentedControl, Stack } from "@mantine/core";
import { memo, useState } from "react";
import { Panel, PanelGroup } from "react-resizable-panels";
import { createHtmlPortalNode, InPortal } from "react-reverse-portal";
import { adapter } from "~/adapter";
import { MiniAdapter } from "~/adapter/mini";
import { Link } from "~/components/Link";
import { PanelDragger } from "~/components/Pane/dragger";
import { Spacer } from "~/components/Spacer";
import { Wordmark } from "~/components/Wordmark";
import { executeEditorQuery } from "~/editor/languages/query";
import { ResultPane } from "~/features/query/components/results/ResultPane";
import { setEditorText } from "~/features/query/services/editor-text";
import { useSetting } from "~/hooks/app/config";
import { useConnectionAndView, useIntent } from "~/hooks/app/routing";
import { useActiveQuery } from "~/hooks/connection/connection";
import { useEventSubscription } from "~/hooks/state/event";
import { useStable } from "~/hooks/state/stable";
import { usePanelMinSize } from "~/hooks/ui/panels";
import { pictoBrain } from "~/shared/assets/pictograms";
import { SetQueryEvent } from "~/shared/util/platform/global-events";
import { useConfigStore } from "~/shell/stores/config";
import { Globals } from "./MiniGlobals";
import classes from "./MiniQueryView.module.scss";
import { QueryPane } from "./QueryPane";
import { VariablesPane } from "./VariablesPane";

const switchPortal = createHtmlPortalNode();

const QueryPaneLazy = memo(QueryPane);
const VariablesPaneLazy = memo(VariablesPane);
const ResultPaneLazy = memo(ResultPane);

export function MiniQueryView() {
	const { updateQueryTab } = useConfigStore();

	const [orientation] = useSetting("appearance", "queryOrientation");
	const [editor, setEditor] = useState(new EditorView());
	const [variablesValid, setVariablesValid] = useState(true);
	const [connection] = useConnectionAndView();

	const [selection, setSelection] = useState<SelectionRange>();
	const active = useActiveQuery();

	const miniAppearance = adapter instanceof MiniAdapter ? adapter.appearance : "normal";
	const miniCorners = adapter instanceof MiniAdapter ? adapter.corners : undefined;

	const showVariables = !!active?.showVariables;

	const setShowVariables = useStable((showVariables: boolean) => {
		if (!active || !connection) return;

		updateQueryTab(connection, {
			id: active?.id,
			showVariables,
		});
	});

	const closeVariables = useStable(() => {
		setShowVariables(false);
	});

	const [hasLineNumbers] = useSetting("appearance", "queryLineNumbers");
	const lineNumbers = adapter instanceof MiniAdapter ? adapter.linenumbers : hasLineNumbers;

	useIntent("run-query", () => {
		if (editor) {
			executeEditorQuery(editor, true);
		}
	});

	useEventSubscription(SetQueryEvent, (query) => {
		if (editor) {
			setEditorText(editor, query);
		}
	});

	const [minResultHeight, wrapperRef] = usePanelMinSize(48, "height");

	return (
		active && (
			<Stack
				gap="md"
				h="100%"
			>
				<Globals />

				<InPortal node={switchPortal}>
					<SegmentedControl
						data={["Query", "Variables"]}
						value={showVariables ? "Variables" : "Query"}
						onChange={() => setShowVariables(!showVariables)}
						className={classes.switcher}
						radius="xs"
					/>
				</InPortal>

				{miniAppearance === "normal" && (
					<Group>
						<Link href="https://github.com/rrflow/connectome-development">
							<Group>
								<Image
									h={32}
									my={-9}
									w="auto"
									src={pictoBrain}
								/>
								<Wordmark size={14} />
							</Group>
						</Link>
						<Spacer />
					</Group>
				)}

				<Box flex={1}>
					<Box
						flex={1}
						h="100%"
						ref={wrapperRef}
					>
						<PanelGroup direction={orientation}>
							<Panel minSize={15}>
								{showVariables ? (
									<VariablesPaneLazy
										isValid={variablesValid}
										switchPortal={switchPortal}
										setIsValid={setVariablesValid}
										closeVariables={closeVariables}
										editor={editor}
										corners={miniCorners}
										lineNumbers={lineNumbers}
									/>
								) : (
									<QueryPaneLazy
										corners={miniCorners}
										editor={editor}
										activeTab={active}
										switchPortal={switchPortal}
										selection={selection}
										showVariables={showVariables}
										lineNumbers={lineNumbers}
										onSaveQuery={noop}
										setShowVariables={setShowVariables}
										onSelectionChange={setSelection}
										onEditorMounted={setEditor}
									/>
								)}
							</Panel>
							<PanelDragger />
							<Panel
								minSize={orientation === "horizontal" ? 35 : minResultHeight}
								defaultSize={50}
							>
								<ResultPaneLazy
									activeTab={active}
									selection={selection}
									editor={editor}
									corners={miniCorners}
								/>
							</Panel>
						</PanelGroup>
					</Box>
				</Box>
			</Stack>
		)
	);
}

export default MiniQueryView;
