import {
	Box,
	Button,
	Center,
	Group,
	Image,
	Paper,
	ScrollArea,
	SimpleGrid,
	Stack,
	Text,
	TextInput,
} from "@mantine/core";
import { useState } from "react";
import { OVERVIEW, useSavepoint } from "~/app/router/savepoint";
import { useConnectionNavigator } from "~/app/router/useConnectionNavigator";
import { useAbsoluteLocation } from "~/app/router/useLocation";
import { projectGroups } from "~/rrflow/projects/project-manager";
import { iconSearch } from "~/shared/assets/icons";
import { pictoBrain } from "~/shared/assets/pictograms";
import { Icon } from "~/shared/ui/icon/Icon";
import { Spacer } from "~/shared/ui/layout/Spacer";
import { PrimaryTitle } from "~/shared/ui/text/PrimaryTitle";
import { Wordmark } from "~/shared/ui/text/Wordmark";
import { useFoundConnections } from "~/shell/connections/connections";
import { LabelFilter, type LabelSelection, NO_LABELS } from "./LabelFilter";
import { LocalStart } from "./LocalStart";
import classes from "./overview.module.scss";
import { ProjectCard } from "./ProjectCard";
import { Resources } from "./Resources";

const Hero = () => (
	<Stack
		align="center"
		gap={0}
		mb="md"
	>
		<Image
			src={pictoBrain}
			w={38}
		/>
		<Wordmark
			mt="md"
			size={24}
		/>
		<Text
			className={classes.subtitle}
			mt={6}
			fz="xs"
			fw={650}
		>
			NATIVE RRFLOW CONTROL SURFACE
		</Text>
		<Text
			mt="xs"
			opacity={0.4}
			c="bright"
		>
			Version {import.meta.env.VERSION}
		</Text>
	</Stack>
);

/** Every saved project under its namespace, and where to start or add one. */
export function OverviewPage() {
	const open = useConnectionNavigator();
	const [, navigate] = useAbsoluteLocation();
	const [search, setSearch] = useState("");
	const [labels, setLabels] = useState<LabelSelection>(NO_LABELS);
	const found = useFoundConnections({
		search,
		labels: labels.chosen,
		labelMode: labels.match,
		labelInclude: labels.include,
	});
	const groups = projectGroups(found);

	useSavepoint(OVERVIEW);

	return (
		<Box
			flex={1}
			pos="relative"
		>
			<ScrollArea
				pos="absolute"
				inset={0}
			>
				<Stack
					maw={1200}
					px="xl"
					mx="auto"
					pb={68}
				>
					<Hero />
					<LocalStart />
					<Group>
						<PrimaryTitle fz={22}>RRFlow projects</PrimaryTitle>
						<Button
							size="xs"
							variant="gradient"
							onClick={() => navigate("/connections/create")}
						>
							Connect instance
						</Button>
						<Spacer />
						<LabelFilter
							value={labels}
							onChange={setLabels}
						/>
						<Paper>
							<TextInput
								w={182}
								size="xs"
								variant="unstyled"
								styles={{ input: { backgroundColor: "unset" } }}
								leftSection={
									<Icon
										path={iconSearch}
										size="sm"
									/>
								}
								aria-label="Search projects"
								placeholder="Search projects..."
								value={search}
								onChange={(event) => setSearch(event.currentTarget.value)}
							/>
						</Paper>
					</Group>

					{groups.length === 0 && (
						<Center my={52}>
							<Text>
								{search || labels.chosen.length > 0
									? "No project matches the filters"
									: "No projects yet. Start local RRFlow above, or connect an instance."}
							</Text>
						</Center>
					)}
					{groups.map(({ group, entries }) => (
						<Stack
							key={group}
							component="section"
							aria-label={group}
							mt="sm"
						>
							<PrimaryTitle
								fz={18}
								fw={600}
							>
								{group}
							</PrimaryTitle>
							<SimpleGrid cols={{ xs: 1, sm: 2, lg: 3 }}>
								{entries.map((entry) => (
									<ProjectCard
										key={entry.id}
										connection={entry}
										onOpen={() => open(entry.id)}
									/>
								))}
							</SimpleGrid>
						</Stack>
					))}

					<Resources />
				</Stack>
			</ScrollArea>
		</Box>
	);
}
