import { adapter } from "~/platform";
import { DatabaseServing } from "./serving";

export function ActionBar() {
	return <>{adapter.isServeSupported && <DatabaseServing />}</>;
}
