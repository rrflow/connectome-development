import { useLayoutEffect } from "react";
import { adapter } from "~/adapter";
import { useSetting } from "~/hooks/app/config";
import { useInterfaceStore } from "~/shell/stores/interface";

const NAME =
	import.meta.env.VITE_Connectome_PREVIEW === "true" ? "Connectome Preview" : "Connectome";

/**
 * Synchronize the title of the window with the current view
 */
export function useTitleSync() {
	const [pinned] = useSetting("behavior", "windowPinned");

	useLayoutEffect(() => {
		const segments: string[] = [];

		segments.push(NAME);

		if (pinned) {
			segments.push("(Pinned)");
		}

		const title = segments.join(" ");

		adapter.setWindowTitle(title);
		useInterfaceStore.getState().setWindowTitle(title);
	}, [pinned]);
}
