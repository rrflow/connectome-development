import { Box, Code, Group, Stack, Text } from "@mantine/core";
import { lazy, Suspense, useState } from "react";
import { iconMarker } from "~/shared/assets/icons";
import { Icon } from "../icon/Icon";
import { LoadingContainer } from "../layout/LoadingContainer";
import { SideDrawer } from "../layout/SideDrawer";
import { Label } from "../text/Label";
import { degreesText, type GeoShape, geoJsonOf, geoLabel } from "./shape";

const GeographyMap = lazy(() => import("./GeographyMap"));

/** The widest the degrees are shown before they are cut, in pixels. */
const TEXT_WIDTH = 300;

const textOf = (shape: GeoShape) =>
	shape.kind === "point"
		? degreesText(shape)
		: `Box ${degreesText(shape.southwest)} to ${degreesText(shape.northeast)}`;

export interface GeographyLinkProps {
	value: GeoShape;
	/** What the shape belongs to, such as the record and field it locates. */
	title: string;
}

/** A point or box in degrees, which opens it on a map with its coordinates and its GeoJSON. */
export function GeographyLink({ value, title }: GeographyLinkProps) {
	const [opened, setOpened] = useState(false);
	return (
		<>
			<Group
				wrap="nowrap"
				gap={0}
				c="violet.5"
				style={{ cursor: "pointer" }}
				onClick={(event) => {
					event.stopPropagation();
					setOpened(true);
				}}
			>
				<Text
					fz="sm"
					truncate
					maw={TEXT_WIDTH}
				>
					{textOf(value)}
				</Text>
				<Icon path={iconMarker} />
			</Group>
			<SideDrawer
				opened={opened}
				onClose={() => setOpened(false)}
				icon={iconMarker}
				title="Geography explorer"
			>
				<Text
					ff="monospace"
					fz="sm"
					c="slate"
				>
					{title}
				</Text>
				<Stack
					gap={6}
					flex={1}
				>
					<Box flex={1}>
						<Suspense fallback={<LoadingContainer visible />}>
							<GeographyMap value={value} />
						</Suspense>
					</Box>
					<Label mt={20}>Contents</Label>
					<Box c="cyan.4">{geoLabel(value)}</Box>
					<Code block>{JSON.stringify(geoJsonOf(value), null, 2)}</Code>
				</Stack>
			</SideDrawer>
		</>
	);
}
