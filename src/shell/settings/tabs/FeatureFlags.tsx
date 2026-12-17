import { Group, Select, Stack, Text } from "@mantine/core";
import { useState } from "react";
import { iconReset } from "~/shared/assets/icons";
import { matchesWords } from "~/shared/lib/text";
import { ActionButton } from "~/shared/ui/controls/ActionButton";
import { Icon } from "~/shared/ui/icon/Icon";
import { Spacer } from "~/shared/ui/layout/Spacer";
import { featureFlags, schema, useFeatureFlags } from "~/shell/config/feature-flags";
import { NoMatches, SettingsPage, SettingsSearch } from "../layout";

type Flag = keyof typeof schema;

function FlagRow({ flag }: { flag: Flag }) {
	const [flags, setFlags] = useFeatureFlags();
	const value = flags[flag];
	const standard = featureFlags.initialStore[flag];
	// A select holds text; the option it stands for is what is set.
	const options = new Map(schema[flag].options.map((option) => [String(option), option]));
	return (
		<Group gap="xs">
			<Text
				fw={600}
				c="bright"
			>
				{flag}
			</Text>
			<Text c="obsidian">({typeof value})</Text>
			<Spacer />
			{value !== standard && (
				<ActionButton
					variant="subtle"
					label="Reset to default"
					onClick={() => setFlags({ [flag]: standard })}
				>
					<Icon path={iconReset} />
				</ActionButton>
			)}
			<Select
				aria-label={flag}
				size="xs"
				data={[...options.keys()]}
				value={String(value)}
				onChange={(chosen) => setFlags({ [flag]: options.get(chosen ?? "") ?? standard })}
			/>
		</Group>
	);
}

export function FeatureFlagsTab() {
	const [flags] = useFeatureFlags();
	const [search, setSearch] = useState("");
	const found = (Object.keys(flags) as Flag[]).filter((flag) => matchesWords(search, flag));
	return (
		<SettingsPage>
			<SettingsSearch
				placeholder="Search flags"
				value={search}
				onChange={setSearch}
			/>
			{found.length === 0 && <NoMatches>No flags matched your search</NoMatches>}
			<Stack>
				{found.map((flag) => (
					<FlagRow
						key={flag}
						flag={flag}
					/>
				))}
			</Stack>
		</SettingsPage>
	);
}
