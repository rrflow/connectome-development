import type { Connection } from "../config/model/connection.ts";
import { getConnectionById } from "../config/read.ts";
import { useStable } from "../shared/hooks/useStable.ts";
import { useAbsoluteLocation } from "./useLocation";

/** Where a connection opens, by what it reaches. */
const PLACES: Record<NonNullable<Connection["target"]>, string> = {
	"control-plane": "control",
	diagnostics: "diagnostics",
	runtime: "runtime",
};

/** Opens a saved connection. One that is gone, or reaches nothing yet, opens nothing. */
export function useConnectionNavigator() {
	const [, navigate] = useAbsoluteLocation();
	return useStable((id: string) => {
		const connection = getConnectionById(id);
		if (connection?.target) navigate(`/${PLACES[connection.target]}/${encodeURIComponent(id)}`);
	});
}
