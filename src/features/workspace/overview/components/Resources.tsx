import { Anchor, Box, Group, Image, Paper, SimpleGrid, Text, UnstyledButton } from "@mantine/core";
import { adapter } from "~/platform/current-adapter";
import { iconChevronRight } from "~/shared/assets/icons";
import { pictoBrain, pictoHandsOn, pictoUniversity } from "~/shared/assets/pictograms";
import { Icon } from "~/ui/icon/Icon";
import { PrimaryTitle } from "~/ui/text/PrimaryTitle";

const ENGINE = "https://github.com/rrflow/rrflow-development";

const RESOURCES = [
	{
		title: "Runtime protocol",
		about: "RRFlow transport and rrflowQL reference",
		image: pictoBrain,
		url: `${ENGINE}/tree/main/docs/reference/protocol`,
	},
	{
		title: "Connectome source",
		about: "Inspect and evolve the native desktop client",
		image: pictoHandsOn,
		url: "https://github.com/rrflow/connectome-development",
	},
	{
		title: "RRFlow engine",
		about: "Inspect the runtime, storage, and execution core",
		image: pictoUniversity,
		url: ENGINE,
	},
];

/** Where to read more, each opened in the browser. */
export const Resources = () => (
	<Box
		component="section"
		mt={36}
	>
		<PrimaryTitle
			fz={22}
			mb="md"
		>
			Resources
		</PrimaryTitle>
		<SimpleGrid cols={{ xs: 1, sm: 2 }}>
			{RESOURCES.map(({ title, about, image, url }) => (
				<UnstyledButton
					key={title}
					onClick={() => adapter.openUrl(url)}
				>
					<Anchor
						variant="glow"
						c="var(--mantine-color-text)"
					>
						<Paper p="lg">
							<Group
								wrap="nowrap"
								gap="lg"
							>
								<Image
									src={image}
									w={42}
									h={42}
								/>
								<Box flex={1}>
									<Text
										c="bright"
										fw={600}
										fz="xl"
									>
										{title}
									</Text>
									<Text>{about}</Text>
								</Box>
								<Icon path={iconChevronRight} />
							</Group>
						</Paper>
					</Anchor>
				</UnstyledButton>
			))}
		</SimpleGrid>
	</Box>
);
