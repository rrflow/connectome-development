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
import "~/shared/assets/styles/variants.scss";

import "~/platform";

import { RouterProvider } from "@tanstack/react-router";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { createRoot } from "react-dom/client";
import { router } from "~/app/router/router";
import { defineCompletionIcons } from "~/editor/core/icons";
import { adapter } from "~/platform";
import { startConfigSync } from "~/shell/config/sync";

(async () => {
	dayjs.extend(relativeTime);

	// Synchronize the config to the store
	await startConfigSync();

	// Initialize adapter
	await adapter.initialize();

	// Pictures for the editors' completions
	defineCompletionIcons();

	// Render the app component
	const root = document.querySelector("#root");

	if (!root) {
		throw new Error("Root element not found");
	}

	createRoot(root).render(<RouterProvider router={router} />);
})();
