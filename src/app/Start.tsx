import "@xyflow/react/dist/style.css";
import "@mantine/core/styles.layer.css";
import "@mantine/notifications/styles.css";
import "@mantine/charts/styles.css";
import "@mantine/dates/styles.css";
import "mantine-contextmenu/styles.layer.css";

import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";

import "~/shared/assets/styles/layers.scss";
import "~/shared/assets/styles/global.scss";
import "~/shared/assets/styles/accent.scss";
import "~/shared/assets/styles/theme.scss";

import { RouterProvider } from "@tanstack/react-router";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { createRoot } from "react-dom/client";
import { router } from "~/app/router/router";
import { defineCompletionIcons } from "~/editor/core/icons";
import { adapter } from "~/platform/current-adapter";
import { clearScratch } from "~/rrflow/projects/scratch";
import { startConfigSync } from "~/shell/sync/sync";

/** Draws the window once what was saved is read, so nothing is drawn twice. */
async function start() {
	dayjs.extend(relativeTime);
	await startConfigSync();
	await adapter.initialize();
	// Before a saved view could open one that is about to go. Failing to leaves
	// it listed, where it can be discarded by hand.
	await clearScratch().catch((error) =>
		console.error("Connectome could not clear its scratch projects", error),
	);
	defineCompletionIcons();

	const root = document.querySelector("#root");
	if (!root) throw new Error("The page has no element to draw in");
	createRoot(root).render(<RouterProvider router={router} />);
}

void start();
