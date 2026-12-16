import { Menu, MenuItem, PredefinedMenuItem, Submenu } from "@tauri-apps/api/menu";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect } from "react";
import { useCommandDispatcher, useCommandKeybinds, useCommandRegistry } from "~/providers/Commands";
import { applicationMenus, type MenuEntry } from "./menus";

/** A keybinding as Tauri writes an accelerator, such as `CmdOrCtrl+SHIFT+P`. */
export function accelerator(binding: string[] | undefined): string | undefined {
	if (!binding?.length) return undefined;
	return binding
		.map((key) => (/^(mod|meta)$/i.test(key) ? "CmdOrCtrl" : key.toUpperCase()))
		.join("+");
}

/**
 * Keeps the macOS menu bar on this window's commands and keybindings. The bar
 * belongs to the application and not to a window, so a window puts its own
 * menu up again whenever it is focused.
 */
export function useNativeMenuBar() {
	const keybinds = useCommandKeybinds();
	const commands = useCommandRegistry();
	const dispatch = useCommandDispatcher();

	useEffect(() => {
		const build = (entry: MenuEntry) => {
			switch (entry.kind) {
				case "separator":
					return PredefinedMenuItem.new({ item: "Separator" });
				case "system":
					return PredefinedMenuItem.new({ item: entry.item });
				case "action":
					return MenuItem.new({ id: entry.id, text: entry.name, action: entry.run });
				case "command":
					return MenuItem.new({
						id: entry.id,
						text: entry.name,
						enabled: commands.has(entry.id),
						accelerator: accelerator(keybinds.get(entry.id)),
						action: () => dispatch(entry.id),
					});
			}
		};
		let current = true;
		const show = async () => {
			const items = await Promise.all(
				applicationMenus().map(async ({ id, name, entries }) =>
					Submenu.new({ id, text: name, items: await Promise.all(entries.map(build)) }),
				),
			);
			const menu = await Menu.new({ id: getCurrentWindow().label, items });
			// A newer set of commands may have replaced this one while it was built.
			if (current) await menu.setAsAppMenu();
		};
		void show();
		const focused = getCurrentWindow().listen("tauri://focus", show);
		return () => {
			current = false;
			void focused.then((stop) => stop());
		};
	}, [commands, keybinds, dispatch]);
}
