import { createFileRoute } from "@tanstack/react-router";
import { ProjectLayout } from "~/project/Layout";

export const Route = createFileRoute("/runtime/$id")({
	component: () => {
		const { id } = Route.useParams();
		return (
			<ProjectLayout
				key={id}
				id={id}
			/>
		);
	},
});
