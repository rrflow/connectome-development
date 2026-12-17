import { Box, Divider, Flex, Stack, Text } from "@mantine/core";
import { Fragment, useMemo, useState } from "react";
import { matchesWords } from "~/shared/lib/text";
import { Spacer } from "~/shared/ui/layout/Spacer";
import { NoMatches, SettingsPage, SettingsSearch, SettingsSection } from "../layout";
import type { Preference } from "../preferences/model";
import { PreferenceInput } from "../preferences/PreferenceInput";
import { usePreferences } from "../preferences/usePreferences";

function PreferenceRow({ preference }: { preference: Preference }) {
	const { id, name, description, control } = preference;
	return (
		<Flex
			id={id}
			w="100%"
			align="center"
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
				label={name}
				control={control}
			/>
		</Flex>
	);
}

export function PreferencesTab() {
	const [search, setSearch] = useState("");
	const all = usePreferences();
	const sections = useMemo(
		() =>
			all
				.map((section) => ({
					...section,
					preferences: section.preferences.filter(({ name, description }) =>
						[name, description].some((text) => matchesWords(search, text)),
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
