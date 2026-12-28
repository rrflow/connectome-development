import { Box, Drawer, Stack, Text } from "@mantine/core";
import { GLOSSARY, GLOSSARY_SECTIONS } from "~/shared/ui/glossary/glossary";

export interface GlossaryDrawerProps {
	opened: boolean;
	onClose: () => void;
}

export function GlossaryDrawer({ opened, onClose }: GlossaryDrawerProps) {
	return (
		<Drawer
			opened={opened}
			onClose={onClose}
			position="right"
			size="md"
			title="What these words mean"
		>
			<Stack gap="xl">
				{GLOSSARY_SECTIONS.map((section) => (
					<Box key={section.title}>
						<Text
							fw={700}
							c="bright"
							mb="sm"
						>
							{section.title}
						</Text>
						<Stack gap="md">
							{section.terms.map((id) => (
								<Box key={id}>
									<Text
										fw={600}
										fz="sm"
									>
										{GLOSSARY[id].term}
									</Text>
									<Text
										fz="sm"
										c="slate"
									>
										{GLOSSARY[id].meaning}
									</Text>
								</Box>
							))}
						</Stack>
					</Box>
				))}
			</Stack>
		</Drawer>
	);
}
