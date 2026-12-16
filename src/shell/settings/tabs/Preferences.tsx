import { Box, Divider, Flex, Stack, Text } from "@mantine/core";
import { Fragment, useMemo, useState } from "react";
import { PreferenceInput } from "~/components/Inputs/preference";
import { Spacer } from "~/components/Spacer";
import {
	FlagSetController,
	type Preference,
	useComputedPreferences,
} from "~/shared/util/config/preferences";
import { fuzzyMatch } from "~/shared/util/text/helpers";
import { NoMatches, SettingsPage, SettingsSearch, SettingsSection } from "../layout";

function PreferenceRow({ preference }: { preference: Preference }) {
	const { id, name, description, controller } = preference;
	// A set of flags is a grid, so it goes below its name and not beside it.
	const below = controller instanceof FlagSetController;
	return (
		<Flex
			id={id}
			w="100%"
			align={below ? "stretch" : "center"}
			direction={below ? "column" : "row"}
		>
			<Box>
				<Text
					c="bright"
					fw={500}
				>
					{name}
				</Text>
				{description && (
					<Text
						fz="sm"
						c="obsidian"
					>
						{description}
					</Text>
				)}
			</Box>
			<Spacer />
			<PreferenceInput
				controller={controller}
				mt={below ? "lg" : undefined}
			/>
		</Flex>
	);
}

export function PreferencesTab() {
	const [search, setSearch] = useState("");
	const all = useComputedPreferences();
	const sections = useMemo(
		() =>
			all
				.map((section) => ({
					...section,
					preferences: section.preferences.filter(({ name, description }) =>
						[name, description].some((text) => fuzzyMatch(search, text)),
					),
				}))
				.filter(({ preferences }) => preferences.length > 0),
		[all, search],
	);

	return (
		<SettingsPage>
			<SettingsSearch
				placeholder="Search preferences"
				value={search}
				onChange={setSearch}
			/>
			{sections.length === 0 && <NoMatches>No preferences matched your search</NoMatches>}
			<Stack gap={52}>
				{sections.map((section) => (
					<SettingsSection
						key={section.name}
						id={section.id}
						label={section.name}
					>
						{section.preferences.map((preference, index) => (
							<Fragment key={preference.name}>
								{index > 0 && <Divider />}
								<PreferenceRow preference={preference} />
							</Fragment>
						))}
					</SettingsSection>
				))}
			</Stack>
		</SettingsPage>
	);
}
