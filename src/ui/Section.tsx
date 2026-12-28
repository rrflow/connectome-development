import { Box, Group, Stack, Text } from "@mantine/core";
import type { PropsWithChildren, ReactNode } from "react";
import { Explained } from "./Explained";

export interface SectionProps {
	title: ReactNode;
	/** What the section is for: one step away beside content, in place of it when there is none. */
	description?: ReactNode;
	rightSection?: ReactNode;
}

const Heading = ({ children }: PropsWithChildren) => (
	<Text
		c="bright"
		fw={700}
		fz={17}
	>
		{children}
	</Text>
);

/** A titled part of a page. */
export const Section = (props: PropsWithChildren<SectionProps>) => {
	const { title, description, rightSection, children } = props;
	const explains = description !== undefined && children !== undefined;
	return (
		<Box component="section">
			<Group justify="space-between">
				{explains ? (
					<Explained help={description}>
						<Heading>{title}</Heading>
					</Explained>
				) : (
					<Heading>{title}</Heading>
				)}
				{rightSection}
			</Group>
			<Stack
				pt="md"
				pb="xl"
			>
				{children ?? <Text>{description}</Text>}
			</Stack>
		</Box>
	);
};
