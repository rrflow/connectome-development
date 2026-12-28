import { Text, type TextProps } from "@mantine/core";
import type { PropsWithChildren } from "react";

/** The title of a page or a window. */
export const PrimaryTitle = (props: PropsWithChildren<TextProps>) => (
	<Text
		c="bright"
		fw={700}
		fz={20}
		{...props}
	/>
);
