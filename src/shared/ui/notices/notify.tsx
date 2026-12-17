import { Text, UnstyledButton } from "@mantine/core";
import { hideNotification, showNotification } from "@mantine/notifications";
import type { ReactNode } from "react";
import { newId } from "~/shared/lib/values";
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
