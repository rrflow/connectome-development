import { Box, Center, Drawer, Group, Modal, Stack, Text, ThemeIcon, Title } from "@mantine/core";
import { type ComponentType, useEffect, useState } from "react";
import { isDesktop } from "~/platform";
import {
	iconBalance,
	iconChevronRight,
	iconClose,
	iconCommand,
	iconDownload,
	iconFlag,
	iconHelp,
	iconPlay,
	iconServer,
	iconTransfer,
	iconTune,
} from "~/shared/assets/icons";
import { ActionButton } from "~/shared/ui/controls/ActionButton";
import { Entry } from "~/shared/ui/controls/Entry";
import { Icon } from "~/shared/ui/icon/Icon";
import { Spacer } from "~/shared/ui/layout/Spacer";
import { Wordmark } from "~/shared/ui/text/Wordmark";
import { useFeatureFlags } from "~/shell/config/feature-flags";
import { useIntent } from "~/shell/intents/useIntent";
import { UpdateProgress } from "~/shell/notices/UpdateNotice";
import { useUpdate } from "~/shell/notices/useUpdate";
import { useInterfaceStore } from "~/shell/stores/interface";
import classes from "./style.module.scss";
import { AboutTab } from "./tabs/About";
import { FeatureFlagsTab } from "./tabs/FeatureFlags";
import { KeybindingsTab } from "./tabs/Keybindings";
import { LicensesTab } from "./tabs/Licenses";
import { ManageDataTab } from "./tabs/ManageData";
import { PreferencesTab } from "./tabs/Preferences";
import { ServingTab } from "./tabs/Serving";
import { TemplatesTab } from "./tabs/Templates";

interface SettingsTab {
	id: string;
	name: string;
	icon: string;
	body: ComponentType;
}

/** Every tab, in the order the sidebar lists them. */
const TABS: SettingsTab[] = [
	{ id: "preferences", name: "Preferences", icon: iconTune, body: PreferencesTab },
	{ id: "keybindings", name: "Keybindings", icon: iconCommand, body: KeybindingsTab },
	{ id: "templates", name: "Templates", icon: iconServer, body: TemplatesTab },
	{ id: "serving", name: "Database Serving", icon: iconPlay, body: ServingTab },
	{ id: "manage-data", name: "Backup & Restore", icon: iconTransfer, body: ManageDataTab },
	{ id: "feature-flags", name: "Feature Flags", icon: iconFlag, body: FeatureFlagsTab },
	{ id: "licenses", name: "OSS Licenses", icon: iconBalance, body: LicensesTab },
	{ id: "about", name: "About", icon: iconHelp, body: AboutTab },
];

/** Offers a newer version at the foot of the sidebar. */
function AvailableUpdate() {
	const { startUpdate, ...progress } = useUpdate();
	return (
		<Entry
			onClick={startUpdate}
			className={classes.update}
			variant="light"
			color="obsidian"
			leftSection={
				<ThemeIcon
					variant="gradient"
					radius="xs"
					className={classes.updateIcon}
				>
					<Icon
						path={iconDownload}
						c="bright"
					/>
				</ThemeIcon>
			}
		>
			<Text fw={600}>New version available</Text>
			<UpdateProgress
				{...progress}
				fz="sm"
			/>
		</Entry>
	);
}

function Sidebar(props: { tabs: SettingsTab[]; open: string; onOpen: (id: string) => void }) {
	const update = useInterfaceStore((state) => state.availableUpdate);
	return (
		<Stack
			py="lg"
			px="xl"
			h="100%"
			gap="xs"
		>
			<Center
				mb="lg"
				py={4}
			>
				<Wordmark size={18} />
			</Center>
			{props.tabs.map(({ id, name, icon }) => (
				<Entry
					key={id}
					variant="subtle"
					isActive={id === props.open}
					onClick={() => props.onOpen(id)}
					leftSection={<Icon path={icon} />}
				>
					{name}
				</Entry>
			))}
			{update && (
				<>
					<Spacer />
					<AvailableUpdate />
				</>
			)}
		</Stack>
	);
}

/** The settings window: a tab list, beside the open tab or over it when narrow. */
export function Settings() {
	const [flags, setFlags] = useFeatureFlags();
	const [opened, setOpened] = useState(false);
	const [listed, setListed] = useState(false);
	const [open, setOpen] = useState(TABS[0].id);
	const [section, setSection] = useState<string>();

	const available: Record<string, boolean> = {
		serving: isDesktop,
		"feature-flags": Boolean(flags.feature_flags),
	};
	const tabs = TABS.filter(({ id }) => id === open || (available[id] ?? true));
	const tab = TABS.find(({ id }) => id === open) ?? TABS[0];

	const show = (id: string) => {
		setListed(false);
		setOpen(id);
	};

	useIntent("open-settings", (payload) => {
		if (payload.tab) {
			setOpen(payload.tab);
			// The flags tab is hidden until someone asks for it by name.
			if (payload.tab === "feature-flags") setFlags({ feature_flags: true });
		}
		setSection(payload.section);
		setOpened(true);
	});

	// A section asked for is scrolled to once the window has opened on its tab.
	useEffect(() => {
		if (!opened || !section) return;
		const timer = setTimeout(() => {
			document
				.getElementById(section)
				?.scrollIntoView({ behavior: "smooth", block: "start" });
			setSection(undefined);
		}, 250);
		return () => clearTimeout(timer);
	}, [opened, section]);

	const sidebar = (
		<Sidebar
			tabs={tabs}
			open={open}
			onOpen={show}
		/>
	);

	return (
		<Modal
			opened={opened}
			onClose={() => setOpened(false)}
			padding={0}
			size={1200}
		>
			<Group
				id="settings"
				pos="relative"
				h="calc(100vh - 100px)"
				mah={800}
				gap="xs"
				align="stretch"
				wrap="nowrap"
			>
				<Box
					className={classes.sidebar}
					visibleFrom="md"
				>
					{sidebar}
				</Box>
				<Drawer
					hiddenFrom="md"
					withCloseButton={false}
					opened={listed}
					onClose={() => setListed(false)}
					portalProps={{ target: "#settings" }}
					overlayProps={{ backgroundOpacity: 0.35 }}
					padding={0}
					size={250}
				>
					{sidebar}
				</Drawer>
				<Stack
					pl="xl"
					pt="xl"
					gap={0}
					flex={1}
					miw={0}
				>
					<Group
						mb={26}
						mx="xs"
					>
						<ActionButton
							hiddenFrom="md"
							label="Toggle sidebar"
							onClick={() => setListed(!listed)}
						>
							<Icon path={iconChevronRight} />
						</ActionButton>
						<Title
							size={26}
							c="bright"
						>
							{tab.name}
						</Title>
						<Spacer />
						<ActionButton
							mr="xl"
							label="Close settings"
							onClick={() => setOpened(false)}
						>
							<Icon path={iconClose} />
						</ActionButton>
					</Group>
					<tab.body />
				</Stack>
			</Group>
		</Modal>
	);
}
