import { createFileRoute } from "@tanstack/react-router";
import type { BoardLink } from "~/features/engine/components/board";
import { EngineTab } from "~/features/engine/components/EngineTab";
import { useLensProps, useProject } from "~/project/context";
import { iconTarget } from "~/shared/assets/icons";

export const Route = createFileRoute("/runtime/$id/engine/cursor")({
	staticData: {
		menu: {
			label: "One engine",
			order: 0,
			icon: iconTarget,
			hint: "rrflowDB, rrflowKV, rrflowQL and rrflowCLD on the one change cursor they share, live.",
		},
	},
	component: View,
});

function View() {
	const { session } = useProject();
	const lens = useLensProps();
	const navigate = Route.useNavigate();
	const params = Route.useParams();
	// One place says which view shows each part of the engine in full.
	const open = (link: BoardLink) => {
		switch (link) {
			case "measurements":
				return navigate({ to: "/runtime/$id/developer/measurements", params });
			case "storage":
				return navigate({ to: "/runtime/$id/engine/storage", params });
			case "lsm":
				return navigate({ to: "/runtime/$id/engine/lsm", params });
			case "cld":
				return navigate({ to: "/runtime/$id/engine/cld", params });
			case "query":
				return navigate({ to: "/runtime/$id/query/editor", params });
			case "records":
				return navigate({ to: "/runtime/$id/knowledge/records", params });
			case "vectors":
				return navigate({ to: "/runtime/$id/knowledge/vectors", params });
			case "schema":
				return navigate({ to: "/runtime/$id/knowledge/models", params });
		}
	};
	return session ? (
		<EngineTab
			connection={session}
			{...lens}
			onOpen={open}
		/>
	) : null;
}
