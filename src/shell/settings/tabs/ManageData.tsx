import { Button, Checkbox, Group, MultiSelect, Stack, Text } from "@mantine/core";
import { assign } from "radash";
import { useState } from "react";
import { adapter } from "~/adapter";
import { Icon } from "~/components/Icon";
import { useConnectionList } from "~/hooks/connection/connection";
import { iconCheck, iconDownload, iconUpload } from "~/shared/assets/icons";
import { JSON_FILTER } from "~/shared/config/constants";
import { backupConfig } from "~/shared/util/config/config";
import { applyMigrations } from "~/shared/util/config/migrator";
import { showErrorNotification, showInfo } from "~/shared/util/text/helpers";
import { useConfigStore } from "~/shell/stores/config";
import { SettingsPage, SettingsSection } from "../layout";

/** The configuration inside a backup file, or nothing when it is not one. */
export function backedUpConfig(content: string): object | undefined {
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
		adapter.saveFile("Save config backup", "Connectome-backup.json", [JSON_FILTER], async () =>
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
		const [file] = await adapter.openFile("Select a backup file", [JSON_FILTER], false);
		if (!file) return;
		const found = backedUpConfig(await file.text());
		setConfig(found);
		if (!found) {
			showErrorNotification({
				title: "Restore failed",
				content: "Invalid backup file provided",
			});
		}
	};

	const apply = (backup: object) => {
		useConfigStore.setState(assign(useConfigStore.getState(), applyMigrations(backup)));
		setConfig(undefined);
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
