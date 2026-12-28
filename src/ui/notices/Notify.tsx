import { Text, UnstyledButton } from "@mantine/core";
import { hideNotification, showNotification } from "@mantine/notifications";
import type { ReactNode } from "react";
import { newId } from "../../shared/lib/values.ts";
import { presentNotices } from "../../shared/notices.ts";
import { openErrorDetails } from "./ErrorDetails";

interface Notice {
	title: ReactNode;
	subtitle: ReactNode;
}

/** Says that something was done. */
export function showInfo({ title, subtitle }: Notice) {
	showNotification({ color: "rrflow", title, message: subtitle });
}

/** Says that something was done, but not all of it, or not as asked. */
export function showWarning({ title, subtitle }: Notice) {
	showNotification({ color: "orange", title, message: subtitle });
}

/**
 * Says that something failed. An error stays until it is dismissed and opens
 * its details; what the engine said in words is shown as it is.
 */
export function showError({ title, content }: { title: ReactNode; content: unknown }) {
	if (!(content instanceof Error)) {
		showNotification({ color: "red", title, message: String(content) });
		return;
	}
	const id = newId();
	showNotification({
		id,
		color: "red",
		autoClose: false,
		title,
		message: (
			<UnstyledButton
				onClick={() => {
					hideNotification(id);
					openErrorDetails(title, content);
				}}
			>
				<Text td="underline">Show what went wrong</Text>
			</UnstyledButton>
		),
	});
}

// What the layers below the interface raise is shown here, as their own calls would be.
presentNotices((notice) => {
	if (notice.kind === "error") showError(notice);
	else if (notice.kind === "warning") showWarning(notice);
	else showInfo(notice);
});
