/*
 * A saved connection: where an engine or a control plane answers, what is
 * expected there, and everything this window keeps about the project behind
 * it. No password is ever in it. Signing in to RRD is the engine's own, with
 * the operator credential file the native process reads.
 */
import { type } from "arktype";
import { Diagram } from "./diagram.ts";
import { HistoryQuery, QueryTab } from "./queries.ts";
import { WorkbenchState } from "./workbench.ts";

/** Where something listens: the protocol, and the host with its port. */
export const Endpoint = type({
	protocol: "'http' | 'https' = 'http'",
	host: "string = ''",
}).onUndeclaredKey("delete");

/** What a project's engine is expected to be, and how it is reached. */
const Runtime = type({
	"runtimeInstance?": "string",
	/** An SSH config host that carries a loopback-only engine on another machine. */
	"runtimeSshHost?": "string",
	/** The project directory whose instance this connection opens. */
	"runtimeProject?": "string",
	/** The path of the operator credential file; only the native process reads the file. */
	"runtimeCredential?": "string",
});

/** What a new connection is filled from. */
export const Template = Runtime.and({
	id: "string",
	name: "string = ''",
	icon: "number = 0",
	endpoint: Endpoint.default(() => ({ protocol: "http", host: "" })),
	"labels?": "string[]",
}).onUndeclaredKey("delete");

export const Connection = Runtime.and({
	id: "string",
	name: "string = ''",
	target: "'runtime' | 'diagnostics' | 'control-plane' = 'runtime'",
	icon: "number = 0",
	"labels?": "string[]",
	endpoint: Endpoint.default(() => ({ protocol: "http", host: "" })),
	/** The bearer a control plane knows this person by. */
	"controlToken?": "string",
	/** Offered by the container this page came from, so it is not changed here. */
	"instance?": "boolean",
	/** The `namespace::project` the project is kept under and served as. */
	"runtimeName?": "string",
	/** Run the project in an engine process of its own, not the shared one. */
	"runtimeOwnEngine?": "boolean",
	/** A scratch project: its data is deleted when it is discarded or Connectome closes. */
	"runtimeScratch?": "boolean",

	queries: QueryTab.array().default(() => []),
	"activeQuery?": "string",
	queryHistory: HistoryQuery.array().default(() => []),
	queryTabList: "boolean = true",
	/** Tables kept at the top of every list of tables. */
	pinnedTables: type("string[]").default(() => []),
	explorerTableList: "boolean = true",
	designerTableList: "boolean = true",
	/** This project's own choices for its schema diagram. */
	"diagram?": Diagram.partial(),
	/** The table the API reference's guide last documented. */
	"docsTable?": "string",
	/** The properties a graph names each table's records by. */
	"graphLabels?": "Record<string, string[]>",
	"graphShowStray?": "boolean",
	"graphStraightEdges?": "boolean",
	"workbench?": WorkbenchState,
}).onUndeclaredKey("delete");

export type Endpoint = typeof Endpoint.infer;
export type Template = typeof Template.infer;
export type Connection = typeof Connection.infer;
