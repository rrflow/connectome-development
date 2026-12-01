import { ActionIcon, Box, Code, Drawer, Group, Stack, Text } from "@mantine/core";
import { lazy, Suspense, useState } from "react";
import { DrawerResizer } from "~/components/DrawerResizer";
import { Icon } from "~/components/Icon";
import { Label } from "~/components/Label";
import { LoadingContainer } from "~/components/LoadingContainer";
import { PrimaryTitle } from "~/components/PrimaryTitle";
import { Spacer } from "~/components/Spacer";
import { iconClose, iconMarker } from "~/shared/assets/icons";
import { ON_STOP_PROPAGATION } from "~/shared/util/text/helpers";
import { type GeoShape, geoJsonOf, geoLabel } from "../GeographyMap/shape";

const GeographyMap = lazy(() => import("../GeographyMap"));

export interface GeographyDrawerProps {
	opened: boolean;
	data: GeoShape;
	/** What the shape belongs to, such as the record and field it locates. */
	title?: string;
	onClose: () => void;
}

/** A geo row's point or box on a map, with its coordinates and its GeoJSON. */
export function GeographyDrawer({ opened, data, title, onClose }: GeographyDrawerProps) {
	const [width, setWidth] = useState(650);

	return (
		<Drawer
			withCloseButton={false}
			opened={opened}
			onClose={onClose}
			position="right"
			trapFocus={false}
			onClick={ON_STOP_PROPAGATION}
			size={width}
			styles={{
				body: {
					height: "100%",
					display: "flex",
					flexDirection: "column",
				},
			}}
		>
			<DrawerResizer
				minSize={500}
				maxSize={1500}
				onResize={setWidth}
			/>

			<Group
				mb="md"
				gap="sm"
			>
				<PrimaryTitle
					style={{
						display: "flex",
						justifyContent: "center",
						alignItems: "center",
					}}
				>
					<Icon
						path={iconMarker}
						size="sm"
					/>
					Geography explorer
				</PrimaryTitle>

				<Spacer />

				<ActionIcon
					onClick={onClose}
					aria-label="Close geography drawer"
				>
					<Icon path={iconClose} />
				</ActionIcon>
			</Group>

			{title && (
				<Text
					ff="monospace"
					fz="sm"
					c="slate"
				>
					{title}
				</Text>
			)}

			<Stack
				flex={1}
				gap={6}
				style={{ flexShrink: 1, flexBasis: 0 }}
			>
				<Box flex={1}>
					<Suspense fallback={<LoadingContainer visible />}>
						<GeographyMap value={data} />
					</Suspense>
				</Box>

				<Label style={{ marginTop: "20px" }}>Contents</Label>
				<Box c="cyan.4">{geoLabel(data)}</Box>
				<Code block>{JSON.stringify(geoJsonOf(data), null, 2)}</Code>
			</Stack>
		</Drawer>
	);
}
