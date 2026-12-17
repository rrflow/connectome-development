import { Group, Text } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import type { ComponentPropsWithoutRef, MouseEvent } from "react";
import { iconMarker } from "~/shared/assets/icons";
import { Icon } from "~/shared/ui/icon/Icon";
import { GeographyDrawer } from "../GeographyDrawer";
import { degreesText, type GeoShape } from "../GeographyMap/shape";

export function geoText(shape: GeoShape): string {
	return shape.kind === "point"
		? degreesText(shape)
		: `Box ${degreesText(shape.southwest)} to ${degreesText(shape.northeast)}`;
}

export interface GeographyLinkProps extends ComponentPropsWithoutRef<"div"> {
	value: GeoShape;
	/** What the shape belongs to, shown in the drawer. */
	title?: string;
}

/** A point or box in degrees; it opens the geography drawer. */
export const GeographyLink = ({ value, title, ...rest }: GeographyLinkProps) => {
	const [opened, handlers] = useDisclosure();

	const open = (event: MouseEvent) => {
		event.stopPropagation();
		handlers.open();
	};

	return (
		<>
			<Group
				{...rest}
				wrap="nowrap"
				c="violet.5"
				gap={0}
				onClick={open}
				style={{ cursor: "pointer" }}
			>
				<Text
					fz="sm"
					style={{
						whiteSpace: "nowrap",
						overflow: "hidden",
						textOverflow: "ellipsis",
						maxWidth: 300,
					}}
				>
					{geoText(value)}
				</Text>
				<Icon path={iconMarker} />
			</Group>

			<GeographyDrawer
				opened={opened}
				data={value}
				title={title}
				onClose={handlers.close}
			/>
		</>
	);
};
