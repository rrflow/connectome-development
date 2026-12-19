import { NumberInput, Stack, Text, TextInput } from "@mantine/core";
import type { ConnectomeServingSettings } from "~/shell/config/model/settings";
import { useSetting } from "~/shell/config/useSetting";
import { SettingsPage, SettingsSection } from "../layout";

type Of<T> = {
	[K in keyof ConnectomeServingSettings]: ConnectomeServingSettings[K] extends T ? K : never;
}[keyof ConnectomeServingSettings];

interface SettingProps<K> {
	setting: K;
	label: string;
	description: string;
}

function TextSetting({ setting, ...field }: SettingProps<Of<string>> & { placeholder: string }) {
	const [value, setValue] = useSetting("serving", setting);
	return (
		<TextInput
			{...field}
			value={value}
			spellCheck={false}
			onChange={(event) => setValue(event.currentTarget.value)}
		/>
	);
}

/** A size or a pace: nothing below one means anything, so only that is kept. */
function CountSetting({
	setting,
	...field
}: SettingProps<Of<number>> & { min?: number; max?: number }) {
	const [value, setValue] = useSetting("serving", setting);
	return (
		<NumberInput
			{...field}
			min={field.min ?? 1}
			value={value}
			onChange={(next) => {
				if (typeof next === "number" && next > 0) setValue(next);
			}}
		/>
	);
}

export const ServingTab = () => (
	<SettingsPage>
		<Stack
			gap="xl"
			maw={520}
		>
			<Text>
				Connectome Desktop runs one local RRFlow engine, and each project you add is served
				by it under its namespace. Starting a project installs its engram the first time (a
				sealed plan you can read, then its exact apply; an empty folder is installed fresh,
				and RRFlow is added beside the files of any other folder), adds it to the engine on
				a loopback port the operating system chose, and waits until the engram answers an
				authenticated readiness check. The operator credential stays a file the native
				process reads; nothing here asks for a username, a password, or a port.
			</Text>
			<SettingsSection label="Engram">
				<TextSetting
					setting="project"
					label="Project directory"
					description="The directory that holds, or will hold, the engram's .rrflow tree. Leave empty to use the engram Connectome keeps in its own data directory."
					placeholder="Leave empty for Connectome's default engram"
				/>
			</SettingsSection>
			<SettingsSection label="Engine">
				<TextSetting
					setting="executable"
					label="RRFlow executable path"
					description="The rrflow binary Connectome is contracted to. Leave empty to use the one on PATH."
					placeholder="Leave empty to infer from $PATH"
				/>
				<CountSetting
					setting="historySize"
					label="Console history size"
					description="How many lines of the engine's output the serving console keeps."
					max={10_000}
				/>
				<CountSetting
					setting="instanceCheckSeconds"
					label="Instance check interval (seconds)"
					description="How often Connectome looks at every project's instance for one that stopped, or one that was started outside Connectome. Nothing is checked while the window is hidden; it is checked at once when the window is shown again."
				/>
				<CountSetting
					setting="followSeconds"
					label="Look for changed files every (seconds)"
					description="A project you add is read by its engine, which keeps what it knows of your code current by looking for changed files this often. With 0 a project is added without its source being read. A project that is already installed keeps the choice it was installed with."
					min={0}
					max={3_600}
				/>
				<CountSetting
					setting="outputBurstLines"
					label="Console burst (lines)"
					description="How many lines of an engine's output the serving console takes at once. Lines that arrive faster than this allowance comes back are left out of the console; the engine's own log still has them."
				/>
				<CountSetting
					setting="outputRefillMs"
					label="Console refill (milliseconds)"
					description="How long it takes for one line of the console burst to come back."
				/>
			</SettingsSection>
		</Stack>
	</SettingsPage>
);
