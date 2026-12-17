import { Menu } from "@mantine/core";
import { adapter } from "~/adapter";
import { ActionButton } from "~/components/ActionButton";
import { Icon } from "~/components/Icon";
import { useStable } from "~/hooks/state/stable";
import { iconImage } from "~/shared/assets/icons";
import { showErrorNotification } from "~/shared/util/text/helpers";
import { type Snapshot, svgToPng } from "./snapshot";

export interface SnapshotMenuProps {
	/** Title of the picture and the start of its file name, such as "Schema". */
	name: string;
	/** Draws the whole graph when a format is chosen. */
	take: () => Snapshot;
}

/** Saves the whole graph, not only what is on screen, as a PNG or an SVG file. */
export function SnapshotMenu({ name, take }: SnapshotMenuProps) {
	const save = useStable(async (format: "png" | "svg") => {
		const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
		try {
			await adapter.saveFile(
				`Save ${name.toLowerCase()} as ${format.toUpperCase()}`,
				`${base}.${format}`,
				[{ name: format === "png" ? "PNG image" : "SVG image", extensions: [format] }],
				async () => {
					const snapshot = take();
					return format === "png"
						? await svgToPng(snapshot)
						: new Blob([snapshot.svg], { type: "image/svg+xml" });
				},
			);
		} catch (failure) {
			showErrorNotification({
				title: "The picture was not saved",
				content: failure instanceof Error ? failure.message : String(failure),
			});
		}
	});

	return (
		<Menu position="bottom-end">
			<Menu.Target>
				<ActionButton
					label="Save as image"
					variant="subtle"
				>
					<Icon path={iconImage} />
				</ActionButton>
			</Menu.Target>
			<Menu.Dropdown>
				<Menu.Label>The whole graph, not only what is on screen</Menu.Label>
				<Menu.Item onClick={() => save("png")}>Save as PNG</Menu.Item>
				<Menu.Item onClick={() => save("svg")}>Save as SVG</Menu.Item>
			</Menu.Dropdown>
		</Menu>
	);
}
