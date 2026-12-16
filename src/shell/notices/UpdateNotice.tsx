import { ActionIcon, Box, Dialog, Group, Text } from "@mantine/core";
import { Icon } from "~/components/Icon";
import { useDesktopUpdater } from "~/hooks/app/updater";
import { iconClose, iconDownload } from "~/shared/assets/icons";
import { useInterfaceStore } from "~/shell/stores/interface";
import classes from "./style.module.scss";

type Progress = Pick<ReturnType<typeof useDesktopUpdater>, "phase" | "progress" | "version">;

/** Where an update is: offered, being installed, or failed. */
export function UpdateProgress({ phase, progress, version, fz }: Progress & { fz?: string }) {
	const said = {
		idle: `Click to install version ${version}`,
		downloading: `Installing... (${progress}%)`,
		error: "Failed to install update",
	};
	return (
		<Text
			c={phase === "error" ? "red" : "gray.5"}
			fz={fz}
		>
			{said[phase]}
		</Text>
	);
}

/** Offers a newer version in the corner of the window until it is hidden. */
export function UpdateNotice() {
	const opened = useInterfaceStore((state) => state.showAvailableUpdate);
	const hide = useInterfaceStore((state) => state.hideAvailableUpdate);
	const { startUpdate, ...progress } = useDesktopUpdater();
	const corner = "var(--mantine-spacing-xl)";

	return (
		<Dialog
			opened={opened}
			onClose={hide}
			size="lg"
			shadow="sm"
			position={{ bottom: corner, left: corner }}
			transitionProps={{ transition: "slide-up", timingFunction: "ease", duration: 200 }}
			classNames={{ root: classes.notice }}
			onClick={startUpdate}
		>
			<ActionIcon
				aria-label="Hide this update"
				pos="absolute"
				top={8}
				right={8}
				variant="subtle"
				onClick={(event) => {
					event.stopPropagation();
					hide();
				}}
			>
				<Icon path={iconClose} />
			</ActionIcon>
			<Group>
				<Box className={classes.icon}>
					<Icon
						path={iconDownload}
						size="lg"
						c="white"
					/>
				</Box>
				<Box miw={200}>
					<Text
						c="bright"
						fw={500}
						fz="lg"
					>
						New version available
					</Text>
					<UpdateProgress {...progress} />
				</Box>
			</Group>
		</Dialog>
	);
}
