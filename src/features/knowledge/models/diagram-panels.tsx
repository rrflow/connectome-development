import { Box } from "@mantine/core";
import type { ReactNode } from "react";
import { Panel, PanelGroup } from "react-resizable-panels";
import { usePanelMinSize } from "~/shared/ui/hooks/usePanelMinSize";
import { PanelDragger } from "~/shared/ui/layout/ContentPane";

/** The narrowest the table list may be dragged, in pixels. */
const LIST_MIN_WIDTH = 240;

/**
 * The schema diagram's three resizable panes: the table list (when shown), the
 * canvas, and the selected table's definition. It mounts once the schema is
 * read, so the list's pixel minimum is measured on the drawn panes.
 */
export function DiagramPanels({
	height,
	list,
	canvas,
	detail,
}: {
	height: string;
	/** The table list, or `null` while it is hidden. */
	list: ReactNode;
	canvas: ReactNode;
	detail: ReactNode;
}) {
	const [minSize, ref] = usePanelMinSize(LIST_MIN_WIDTH);
	return (
		<Box
			ref={ref}
			h={height}
		>
			<PanelGroup
				direction="horizontal"
				style={{ opacity: minSize === 0 ? 0 : 1 }}
			>
				{list && (
					<>
						<Panel
							id="schema-tables"
							order={1}
							defaultSize={minSize}
							minSize={minSize}
							maxSize={35}
						>
							{list}
						</Panel>
						<PanelDragger />
					</>
				)}
				<Panel
					id="schema-canvas"
					order={2}
					minSize={30}
				>
					{canvas}
				</Panel>
				<PanelDragger />
				<Panel
					id="schema-detail"
					order={3}
					defaultSize={30}
					minSize={20}
				>
					{detail}
				</Panel>
			</PanelGroup>
		</Box>
	);
}
