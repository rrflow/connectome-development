import { Button, Checkbox, Group, MultiSelect, Stack, Text } from "@mantine/core";
import { useState } from "react";
import { adapter } from "~/platform";
import { iconCheck, iconDownload, iconUpload } from "~/shared/assets/icons";
import { Icon } from "~/shared/ui/icon/Icon";
import { showError, showInfo } from "~/shared/ui/notices/notify";
import { backupConfig } from "~/shell/config/backup";
import { CONFIG_VERSION, readConfig } from "~/shell/config/model/config";
import { useConnectionList } from "~/shell/connections/connections";
import { useConfigStore } from "~/shell/stores/config";
import { SettingsPage, SettingsSection } from "../layout";

const JSON_FILE = { name: "JSON File", extensions: ["json"] };

/** The configuration inside a backup file, or nothing when it is not one. */
export function backedUpConfig(content: string): Record<string, unknown> | undefined {
	try {
		const config = JSON.parse(content)?.config;
		return typeof config === "object" && config !== null ? config : undefined;
	} catch {
		return undefined;
	}
}

function Backup() {
	const connections = useConnectionList();
	const [credentials, setCredentials] = useState(false);
	const [limited, setLimited] = useState(false);
	const [chosen, setChosen] = useState<string[]>([]);

	const save = () =>
		adapter.saveFile("Save config backup", "Connectome-backup.json", [JSON_FILE], async () =>
			backupConfig({
				stripSensitive: !credentials,
				// An empty list is every connection.
				connections: limited ? chosen : [],
			}),
		);

	return (
		<SettingsSection label="Backup your configuration">
			<Text>
				Generate a backup of your Connectome configuration which can be restored later.
				<br />
				You can customize the backup to include sensitive details or limit the included
				connections.
			</Text>
			<Checkbox
				label="Include authentication credentials"
				checked={credentials}
				onChange={(event) => setCredentials(event.currentTarget.checked)}
			/>
			<Checkbox
				label="Only include specific connections"
				checked={limited}
				onChange={(event) => setLimited(event.currentTarget.checked)}
			/>
			<MultiSelect
				aria-label="Connections to include"
				data={connections.map(({ id, name }) => ({ value: id, label: name }))}
				value={chosen}
				disabled={!limited}
				onChange={setChosen}
				placeholder={chosen.length === 0 ? "Select connections" : undefined}
			/>
			<Group>
				<Button
					px="xl"
					size="xs"
					variant="gradient"
					disabled={limited && chosen.length === 0}
					rightSection={<Icon path={iconDownload} />}
					onClick={save}
				>
					Save backup
				</Button>
			</Group>
		</SettingsSection>
	);
}

function Restore() {
	const [config, setConfig] = useState<object>();

	const select = async () => {
		const [file] = await adapter.openFile("Select a backup file", [JSON_FILE], false);
		if (!file) return;
		const found = backedUpConfig(await file.text());
		const newer = Number(found?.configVersion ?? 0) > CONFIG_VERSION;
		setConfig(newer ? undefined : found);
		if (newer) {
			showError({
				title: "Restore failed",
				content: "A newer Connectome made this backup. Update this one to restore it.",
			});
		} else if (!found) {
			showError({
				title: "Restore failed",
				content: "Invalid backup file provided",
			});
		}
	};

	const apply = (backup: object) => {
		// What a backup leaves out, such as where the window was left, stays as it is.
		const { config: restored, unread } = readConfig({
			...JSON.parse(JSON.stringify(useConfigStore.getState())),
			...backup,
		});
		useConfigStore.setState(restored);
		setConfig(undefined);
		if (unread.length > 0) {
			const content = new Error(unread.join("\n"));
			showError({ title: "Some of the backup could not be read", content });
			return;
		}
		showInfo({
			title: "Restore successful",
			subtitle: "Your configuration has been restored",
		});
	};

	return (
		<SettingsSection label="Restore configuration">
			<Text>Restore a previously generated backup of your Connectome configuration.</Text>
			<Group>
				<Button
					px="xl"
					size="xs"
					color="obsidian"
					rightSection={<Icon path={iconUpload} />}
					onClick={select}
				>
					Select a backup file
				</Button>
				{config && (
					<Button
						px="xl"
						size="xs"
						variant="gradient"
						rightSection={<Icon path={iconCheck} />}
						onClick={() => apply(config)}
					>
						Apply backup
					</Button>
				)}
			</Group>
		</SettingsSection>
	);
}

export const ManageDataTab = () => (
	<SettingsPage>
		<Stack gap={52}>
			<Backup />
			<Restore />
		</Stack>
	</SettingsPage>
);
