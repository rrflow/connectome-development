import { Box, Group, Image, Menu, Text } from "@mantine/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect, useState } from "react";
import { ActionButton } from "~/components/ActionButton";
import { Icon } from "~/components/Icon";
import { Spacer } from "~/components/Spacer";
import { useCommandDispatcher, useCommandKeybinds, useCommandRegistry } from "~/providers/Commands";
import { displayBinding } from "~/providers/Commands/keybindings";
import { iconClose, iconMaximize, iconMinimize, iconRestore } from "~/shared/assets/icons";
import { pictoBrain } from "~/shared/assets/pictograms";
import { type ApplicationMenu, applicationMenus, type MenuEntry } from "~/shell/menu/menus";
import { useInterfaceStore } from "~/shell/stores/interface";
import classes from "./style.module.scss";

/** Whether the window fills its screen, however it came to. */
function useMaximized() {
	const [maximized, setMaximized] = useState(false);
	useEffect(() => {
		const current = getCurrentWindow();
		const read = () => void current.isMaximized().then(setMaximized);
		read();
		const resized = current.onResized(read);
		return () => void resized.then((stop) => stop());
	}, []);
	return maximized;
}

function Entry({ entry }: { entry: MenuEntry }) {
	const commands = useCommandRegistry();
	const keybinds = useCommandKeybinds();
	const dispatch = useCommandDispatcher();

	switch (entry.kind) {
		case "separator":
			return <Menu.Divider />;
		case "system":
			return null;
		case "action":
			return <Menu.Item onClick={entry.run}>{entry.name}</Menu.Item>;
		case "command": {
			const binding = keybinds.get(entry.id);
			return (
				<Menu.Item
					disabled={!commands.has(entry.id)}
					onClick={() => dispatch(entry.id)}
				>
					<Group gap={8}>
						{entry.name}
						{binding && (
							<>
								<Spacer />
								<Group
									c="obsidian.4"
									gap={2}
									wrap="nowrap"
								>
									{displayBinding(binding)}
								</Group>
							</>
						)}
					</Group>
				</Menu.Item>
			);
		}
	}
}

const TitleMenu = ({ menu }: { menu: ApplicationMenu }) => (
	<Menu position="bottom-start">
		<Menu.Target>
			<Text
				size="md"
				className={classes.menu}
			>
				{menu.name}
			</Text>
		</Menu.Target>
		<Menu.Dropdown p="xs">
			{menu.entries.map((entry, index) => (
				<Entry
					key={"id" in entry ? entry.id : index}
					entry={entry}
				/>
			))}
		</Menu.Dropdown>
	</Menu>
);

/** The window's own title bar, for the systems that do not draw one for it. */
export function TitleBar() {
	const title = useInterfaceStore((state) => state.title);
	const maximized = useMaximized();
	const current = getCurrentWindow();

	const controls = [
		{ label: "Minimize", icon: iconMinimize, run: () => current.minimize() },
		{
			label: maximized ? "Restore" : "Maximize",
			icon: maximized ? iconRestore : iconMaximize,
			run: () => (maximized ? current.unmaximize() : current.maximize()),
		},
		{ label: "Close", icon: iconClose, run: () => current.close(), closes: true },
	];

	return (
		<Box className={classes.bar}>
			<Group gap={0}>
				<Image
					src={pictoBrain}
					w={23}
					m="md"
					data-tauri-drag-region
				/>
				{applicationMenus().map((menu) => (
					<TitleMenu
						key={menu.id}
						menu={menu}
					/>
				))}
			</Group>
			<Box
				className={classes.drag}
				data-tauri-drag-region
			>
				<Text
					c="bright"
					fz="md"
					fw={500}
					data-tauri-drag-region
				>
					{title}
				</Text>
			</Box>
			<Group
				gap={0}
				wrap="nowrap"
			>
				{controls.map(({ label, icon, run, closes }) => (
					<ActionButton
						key={label}
						label={label}
						variant="subtle"
						size="md"
						className={closes ? classes.close : classes.control}
						onClick={() => void run()}
					>
						<Icon path={icon} />
					</ActionButton>
				))}
			</Group>
		</Box>
	);
}
