import { LoadingOverlay } from "@mantine/core";

/** Covers what is being read again. */
export const LoadingContainer = ({ visible }: { visible: boolean }) => (
	<LoadingOverlay
		visible={visible}
		zIndex={1000}
		overlayProps={{ radius: "lg", opacity: 0.75, bg: "obsidian.8" }}
		transitionProps={{ duration: 150 }}
		loaderProps={{ type: "dots" }}
	/>
);
