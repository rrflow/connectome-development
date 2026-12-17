import { useStable } from "~/shared/ui/hooks/useStable";
import type { Connection } from "~/shell/config/model/connection";
import { getConnectionById } from "~/shell/config/read";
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
