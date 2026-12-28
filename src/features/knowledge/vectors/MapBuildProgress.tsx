import { Loader, Progress, Stack, Text } from "@mantine/core";
import { formatCount } from "~/shared/lib/format";
import { type MapBuild, percent, remaining } from "./map-build";

export function MapBuildProgress({ build }: { build: MapBuild | null }) {
	if (!build) {
		return (
			<Stack
				h="100%"
				justify="center"
				align="center"
				gap="xs"
			>
				<Loader />
				<Text c="slate">Reading the collection's vectors…</Text>
			</Stack>
		);
	}
	const estimate = remaining(build);
	return (
		<Stack
			h="100%"
			justify="center"
			align="center"
			gap="sm"
			px="xl"
		>
			<Text
				fw={600}
				c="bright"
			>
				Finding each record's nearest neighbours
			</Text>
			<Progress
				w="100%"
				maw={420}
				color="violet"
				value={percent(build)}
				animated
			/>
			<Text
				fz="sm"
				c="slate"
				ta="center"
				maw={520}
			>
				{formatCount(build.searched)} of {formatCount(build.total)} searches done
				{estimate ? ` · ${estimate}` : ""}. The engine runs one exact search per record, so
				the map takes longer as the collection grows. Other lenses keep working meanwhile.
			</Text>
		</Stack>
	);
}
