import { Menu, Text, UnstyledButton } from "@mantine/core";
import type { ReactNode } from "react";
import { iconDownload, iconUpload } from "~/shared/assets/icons";
import { Icon } from "~/shared/ui/icon/Icon";

/**
 * The project's connection badge, which opens on hover or click to import
 * rows or save and restore the database. Both need a signed-in session; the
 * entries say so while there is none.
 */
export function ConnectionMenu({
	signedIn,
	instance,
	onOpen,
	children,
}: {
	signedIn: boolean;
	/** The engine instance this connection is proved to reach. */
	instance?: string;
	onOpen: (route: string) => void;
	children: ReactNode;
}) {
	const hint = signedIn ? undefined : "Sign in to the project first";
	return (
		<Menu
			trigger="click-hover"
			openDelay={150}
			closeDelay={300}
			position="bottom-end"
			withinPortal
		>
			<Menu.Target>
				<UnstyledButton
					aria-label="Connection actions"
					aria-description={instance}
				>
					{children}
				</UnstyledButton>
			</Menu.Target>
			<Menu.Dropdown>
				<Menu.Label>Engine instance</Menu.Label>
				<Text
					px="sm"
					pb="xs"
					ff="monospace"
					size="xs"
				>
					{instance ?? "Not confirmed"}
				</Text>
				<Menu.Divider />
				<Menu.Label>{hint ?? "This project's data"}</Menu.Label>
				<Menu.Item
					disabled={!signedIn}
					leftSection={<Icon path={iconUpload} />}
					onClick={() => onOpen("knowledge/models?tab=import")}
				>
					Import rows from a file
				</Menu.Item>
				<Menu.Item
					disabled={!signedIn}
					leftSection={<Icon path={iconDownload} />}
					onClick={() => onOpen("knowledge/models?tab=file")}
				>
					Save or restore the database
				</Menu.Item>
			</Menu.Dropdown>
		</Menu>
	);
}
