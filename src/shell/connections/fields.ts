import type { Updater } from "use-immer";
import type { Connection } from "~/shell/config/model/connection";

/** The connection a form is about, and how its fields change it. */
export interface ConnectionFieldsProps {
	value: Connection;
	onChange: Updater<Connection>;
}
