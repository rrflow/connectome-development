import { Box, Center, Stack, Text } from "@mantine/core";
import type { PropsWithChildren, ReactNode } from "react";

/** What stands where the rows would, with what can be done about it under it. */
export const PaneMessage = (props: PropsWithChildren<{ title: string; action?: ReactNode }>) => (
	<Center flex={1}>
		<Stack
			align="center"
			gap="xl"
		>
			<Box ta="center">
				<Text
					fz="lg"
					fw={600}
					c="bright"
				>
					{props.title}
				</Text>
				{props.children}
			</Box>
			{props.action}
		</Stack>
	</Center>
);
