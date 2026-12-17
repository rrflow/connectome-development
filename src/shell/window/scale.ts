import { SCALE_STEPS } from "~/shared/config/constants";
import { useSetting } from "~/shell/config/useSetting";
import { useIntent } from "~/shell/intents/useIntent";

/** The zoom levels Settings offers, in percent, from the smallest. */
const LEVELS = SCALE_STEPS.map(({ value }) => Number(value)).sort((a, b) => a - b);

/** The next level above or below, or the same at either end. */
export const larger = (scale: number) => LEVELS.find((level) => level > scale) ?? scale;
export const smaller = (scale: number) => LEVELS.findLast((level) => level < scale) ?? scale;

/** Zooms the window or its editors, and keeps the window above others. */
export function useWindowControls() {
	const [windowScale, setWindowScale] = useSetting("appearance", "windowScale");
	const [editorScale, setEditorScale] = useSetting("appearance", "editorScale");
	const [pinned, setPinned] = useSetting("behavior", "windowPinned");

	useIntent("increase-window-scale", () => setWindowScale(larger(windowScale)));
	useIntent("decrease-window-scale", () => setWindowScale(smaller(windowScale)));
	useIntent("increase-editor-scale", () => setEditorScale(larger(editorScale)));
	useIntent("decrease-editor-scale", () => setEditorScale(smaller(editorScale)));
	useIntent("toggle-pinned", () => setPinned(!pinned));
}
