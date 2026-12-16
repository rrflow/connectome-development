import { useSetting } from "~/hooks/app/config";
import { useIntent } from "~/hooks/app/routing";
import { clamp } from "~/shared/util/text/helpers";

/** One zoom step, and how far each scale may go, in percent. */
const STEP = 10;
const WINDOW = [75, 150] as const;
const EDITOR = [50, 150] as const;

/** Zooms the window or its editors, and keeps the window above others. */
export function useWindowControls() {
	const [windowScale, setWindowScale] = useSetting("appearance", "windowScale");
	const [editorScale, setEditorScale] = useSetting("appearance", "editorScale");
	const [pinned, setPinned] = useSetting("behavior", "windowPinned");

	const zoomWindow = (step: number) => () => setWindowScale(clamp(windowScale + step, ...WINDOW));
	const zoomEditors = (step: number) => () =>
		setEditorScale(clamp(editorScale + step, ...EDITOR));

	useIntent("increase-window-scale", zoomWindow(STEP));
	useIntent("decrease-window-scale", zoomWindow(-STEP));
	useIntent("increase-editor-scale", zoomEditors(STEP));
	useIntent("decrease-editor-scale", zoomEditors(-STEP));
	useIntent("toggle-pinned", () => setPinned(!pinned));
}
