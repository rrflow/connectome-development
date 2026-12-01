import { Text, Tooltip } from "@mantine/core";
import type { ReactNode } from "react";

export interface HintProps {
	/** What the text means, shown on hover. */
	label: ReactNode;
	children: ReactNode;
}

/** Dotted-underlined text that explains itself on hover. */
export function Hint({ label, children }: HintProps) {
	return (
		<Tooltip
			label={label}
			multiline
			w={300}
			withArrow
			openDelay={150}
		>
			<Text
				span
				inherit
				style={{
					textDecoration: "underline dotted",
					textUnderlineOffset: 3,
					cursor: "help",
				}}
			>
				{children}
			</Text>
		</Tooltip>
	);
}
