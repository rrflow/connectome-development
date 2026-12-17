import { Stack, Text } from "@mantine/core";
import type { PropsWithChildren } from "react";
import { Explained } from "~/shared/ui/Explained";

/** One part of a connection's form: its title, what it is for a step away, and its fields. */
export const ConnectionPart = (props: PropsWithChildren<{ title: string; about: string }>) => (
	<Stack gap="md">
		<Explained help={props.about}>
			<Text
				fz="xl"
				fw={600}
				c="bright"
			>
				{props.title}
			</Text>
		</Explained>
		{props.children}
	</Stack>
);
