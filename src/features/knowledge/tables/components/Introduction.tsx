import { Box, Center, Divider, Group, Paper, Stack, Text } from "@mantine/core";
import type { PropsWithChildren } from "react";
import { dedent } from "~/shared/lib/text";
import { CodeBlock } from "~/shared/ui/code/CodeBlock";
import { Icon } from "~/shared/ui/icon/Icon";

export interface IntroductionProps {
	title: string;
	icon: string;
	/** An example under it. Its code may be written indented in the source. */
	snippet: { title: string; code: string; language: string };
}

const Title = ({ children }: PropsWithChildren) => (
	<Text
		c="bright"
		fz={18}
		fw={600}
	>
		{children}
	</Text>
);

/** What a view is for, in its middle while nothing in it is open. */
export const Introduction = (props: PropsWithChildren<IntroductionProps>) => (
	<Center
		h="100%"
		flex={1}
	>
		<Paper
			w={500}
			shadow="md"
			style={{ overflow: "hidden" }}
		>
			<Stack
				p="xl"
				gap="xl"
			>
				<Group>
					<Icon path={props.icon} />
					<Title>{props.title}</Title>
				</Group>
				{props.children}
			</Stack>
			<Divider mx="xl" />
			<Box p="xl">
				<Title>{props.snippet.title}</Title>
				<CodeBlock
					mt="md"
					value={dedent(props.snippet.code)}
					lang={props.snippet.language}
				/>
			</Box>
		</Paper>
	</Center>
);
