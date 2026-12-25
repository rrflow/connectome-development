import { readFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";
import { FINISHED_PASS } from "./reading-pass";

/** What the pinned engine serves, from the golden offer the RRD process test checks. */
const OFFER = JSON.parse(readFileSync("src/rrflow/fixtures/engine-offer.json", "utf8")) as {
	operations: string[];
	websocket_operations: string[];
	capabilities: { name: string; status: string; limitation: string | null }[];
};
/** The requests the native layer builds for the Documentation view; its own test verifies the file. */
const DOCUMENTED = JSON.parse(readFileSync("src/rrflow/fixtures/documented-calls.json", "utf8"));
/** The capabilities that engine declares, as its capabilities read returns them. */
export const CAPABILITIES = OFFER.capabilities.map((capability) => ({
	contract_version: 1,
	...capability,
}));
/** The permission the engine's catalogue names for the operations the smoke tests restrict. */
const ACTIONS: Record<string, string> = {
	"access-read": "security_read",
	"access-preview": "security_admin",
	"access-apply": "security_admin",
	"audit-read": "audit_read",
};
export const CATALOGUE = {
	endpoints: OFFER.operations.map((operation) =>
		ACTIONS[operation]
			? { operation, action: { source: "fixed", action: ACTIONS[operation] } }
			: { operation },
	),
	websocket_endpoints: OFFER.websocket_operations.map((operation) => ({ operation })),
	families: [],
};

export async function createDiagnosticProfiles(page: Page) {
	await page.route(/http:\/\/localhost:947[78]\/v1\//, async (route) => {
		const requestUrl = new URL(route.request().url());
		const path = requestUrl.pathname;
		const payload =
			path === "/v1/schema/endpoints"
				? CATALOGUE
				: path === "/v1/health/live"
					? { observed_at_unix_ms: 1 }
					: path === "/v1/health/ready"
						? {
								observed_at_unix_ms: 2,
								claim_sequence: 3,
								runtime_cursor: 4,
								backend: "rrflow_kv",
							}
						: {
								protocol: "rrd",
								protocol_version: 1,
								implementation: "rrflow",
								implementation_version: "1.0.0",
								deployment: {
									contract_version: 1,
									deployment_form: "single_node_server",
									storage_profile: "rrflow_kv",
									endpoint_presentation: "loopback_http_websocket",
								},
								configuration: {
									format_version: 1,
									revision: 1,
									configuration_sha256: "b".repeat(64),
								},
								instance: {
									kind: "instance",
									id:
										requestUrl.port === "9478"
											? "diagnostic-profile-b"
											: "diagnostic-profile-a",
								},
								capabilities: CAPABILITIES,
								product_capabilities: {},
							};
		await route.fulfill({
			contentType: "application/json",
			headers: { "Access-Control-Allow-Origin": "*" },
			body: JSON.stringify({
				protocol: "rrd",
				protocol_version: 1,
				request_id: `request-${path}`,
				operation_id: `operation-${path}`,
				outcome: { status: "ok", payload },
			}),
		});
	});

	await page.goto("/connections/create", { waitUntil: "domcontentloaded" });
	await page.getByPlaceholder("Connection name").fill("Diagnostic Profile A");
	await page.getByLabel("RRD host").fill("localhost:9477");
	await page.getByRole("button", { name: "Save & connect to RRD" }).click();
	await expect(page.getByRole("button", { name: "Connection actions" })).toHaveAttribute(
		"aria-description",
		"diagnostic-profile-a",
	);
	const profileA = new URL(page.url()).pathname;
	await page.goto("/connections/create");
	await page.getByPlaceholder("Connection name").fill("Diagnostic Profile B");
	await page.getByLabel("RRD host").fill("localhost:9478");
	await page.getByRole("button", { name: "Save & connect to RRD" }).click();
	await expect(page.getByRole("button", { name: "Connection actions" })).toHaveAttribute(
		"aria-description",
		"diagnostic-profile-b",
	);
	const profileB = new URL(page.url()).pathname;
	await page.getByRole("button", { name: "Knowledge", exact: true }).click();
	await page.getByRole("tab", { name: "Graph", exact: true }).click();
	await page.getByRole("textbox", { name: "Selected project", exact: true }).click();
	await page.getByRole("option", { name: "Diagnostic Profile A" }).click();
	await expect(page).toHaveURL(new RegExp(`${profileA}/knowledge/records$`));
	return { profileA, profileB };
}

export async function openDiagnosticWorkbench(page: Page, profileA: string, profileB: string) {
	await page.getByRole("button", { name: "Reasoning", exact: true }).click();
	await page.getByRole("tab", { name: "Workbench", exact: true }).click();
	await expect(
		page.getByRole("heading", { name: "Prompt workbench", exact: true }),
	).toBeVisible();
	await page.getByLabel("Workbench name", { exact: true }).fill("Diagnostic lifecycle");
	await page.getByRole("button", { name: "Create local workbench", exact: true }).click();
	await page.getByLabel("Note intent", { exact: true }).fill("Manual note remains local");
	await page.getByRole("button", { name: "Save local note", exact: true }).click();
	await expect(
		page.getByText("testing · Manual note remains local", { exact: true }),
	).toBeVisible();
	await page.evaluate(
		({ profileA, profileB, catalogue, capabilities, documented, finishedPass }) => {
			Object.assign(globalThis, { isTauri: true });
			let connectedAt = 101;
			let handshakeInstance = "diagnostic-profile-a";
			let showFlight = false;
			let emptyGraph = false;
			let liveNodeCommitted = false;
			let liveGraphClustered = false;
			let liveHead = 7;
			let unreachable = false;
			let boundedGraph = false;
			let liveChannel: { onmessage: (event: unknown) => void } | null = null;
			let callbackId = 1;
			let failStorage = false;
			let failJobList = false;
			const queryRequests: unknown[] = [];
			const liveRequests: unknown[] = [];
			const changeRequests: { mutations: Record<string, unknown>[] }[] = [];
			const documentationRequests: unknown[] = [];
			// The Functions view's catalogue, kept the way the engine keeps it: one
			// revision per change, and a change from another revision is refused.
			const functionRequests: { command: string; request: any }[] = [];
			// The Parameters view's stored parameters, kept as the engine's
			// schema keeps them: written by PARAM, removed by DROP PARAM.
			const programRequests: string[] = [];
			const storedParameters = [
				{
					parameter: "tax_rate",
					value_type: "decimal",
					value_text: "0.2",
					description: "VAT, as a fraction",
				},
			];
			const runParameterProgram = (text: string) => {
				programRequests.push(text);
				const commit = /;\s*COMMIT;\s*$/.test(text);
				const dropped = /^BEGIN; DROP PARAM (\w+); /.exec(text);
				const written =
					/^BEGIN; PARAM (\w+) VALUE (.*?)(?: DESCRIPTION "((?:[^"\\]|\\.)*)")?; (?:COMMIT|CANCEL);$/s.exec(
						text,
					);
				if (dropped) {
					const at = storedParameters.findIndex(
						(entry) => entry.parameter === dropped[1],
					);
					if (at < 0) {
						throw new Error(
							`RRD refused the request: DROP PARAM ${dropped[1]}: no such parameter`,
						);
					}
					if (commit) storedParameters.splice(at, 1);
				} else if (written) {
					const [, parameter, value_text, description = ""] = written;
					if (/^[a-z]+$/i.test(value_text) && !/^(true|false|null)$/.test(value_text)) {
						throw new Error(
							`RRD refused the request: query parse error at byte 24: expected a value, found "${value_text}"`,
						);
					}
					const value_type = value_text.startsWith('"')
						? "string"
						: value_text.startsWith("(")
							? "list"
							: value_text.startsWith("MAP")
								? "map"
								: value_text.includes(".")
									? "decimal"
									: "unsigned";
					if (commit) {
						const entry = {
							parameter,
							value_type,
							value_text,
							description: description.replace(/\\(.)/g, "$1"),
						};
						const at = storedParameters.findIndex(
							(stored) => stored.parameter === parameter,
						);
						if (at < 0) storedParameters.push(entry);
						else storedParameters[at] = entry;
						storedParameters.sort((a, b) => a.parameter.localeCompare(b.parameter));
					}
				} else {
					throw new Error(
						"RRD refused the request: the harness reads only PARAM programs",
					);
				}
				return { canonical_program: text, state: commit ? "committed" : "aborted" };
			};
			const functionLimits = {
				max_input_bytes: 4096,
				max_output_bytes: 4096,
				memory_bytes: 1048576,
				stack_bytes: 65536,
				max_interrupts: 1000,
				max_fuel: 100000,
			};
			const functionCatalogue = {
				revision: 1,
				functions: [
					{
						id: "allow-claim",
						revision: 1,
						description: null as string | null,
						runtime: "java_script_es2020",
						source: "() => true",
						artifact_sha256: "2".repeat(64),
						artifact_bytes: 10,
						input_shape: { shape: "canonical_value_v1" },
						output_shape: { shape: "boolean" },
						limits: functionLimits,
						definition_sha256: "a".repeat(64),
					},
				] as any[],
				bindings: [
					{
						id: "claim-policy",
						revision: 1,
						function_id: "allow-claim",
						mutation: "assert_claim",
						kind: null,
						event: null,
					},
				] as any[],
				runtimes: [
					{
						runtime: "java_script_es2020",
						profile: "javascript-es2020-json-v1",
						max_artifact_bytes: 65536,
					},
				],
				max_functions: 64,
				max_input_bytes: 262144,
				max_output_bytes: 262144,
				max_description_bytes: 1024,
				new_function_limits: functionLimits,
			};
			const functionsView = () => JSON.parse(JSON.stringify(functionCatalogue));
			// The Access view's read: two principals, a role that inherits another, an
			// issuer and one identity bound to a principal.
			const instancePrefix = { segments: [{ kind: "instance", id: "default" }] };
			const accessRequests: { command: string; request: any }[] = [];
			// What this window's sign-in may do; null is an engine that enforces nothing.
			const sessionActions: string[] | null =
				(globalThis as any).__diagnosticSessionActions ?? null;
			// The principals the last change made a key for; a real engine's keys are random.
			const issuedKeys: string[] = [];
			const accessSnapshot: any = {
				enforced: true,
				revision: 3,
				principals: [
					{
						id: "ada",
						kind: "user",
						credential_revision: 2,
						not_before_unix_ms: 1,
						expires_at_unix_ms: 4000000000000,
						disabled: false,
						role_ids: ["team-lead"],
						grants: [{ action: "session_create", resource_prefix: instancePrefix }],
					},
					{
						id: "build-bot",
						kind: "service",
						credential_revision: 1,
						not_before_unix_ms: 1,
						expires_at_unix_ms: 18446744073709552000,
						disabled: true,
						role_ids: [],
						grants: [{ action: "query_execute", resource_prefix: instancePrefix }],
					},
				],
				roles: [
					{
						id: "team-lead",
						inherits: ["team-reader"],
						grants: [{ action: "query_index_list", resource_prefix: instancePrefix }],
					},
					{
						id: "team-reader",
						inherits: [],
						grants: [
							{
								action: "query_execute",
								resource_prefix: instancePrefix,
								data_policy: {
									rows: [
										{ field: "team", value: { type: "string", value: "red" } },
									],
									allowed_fields: ["name", "team"],
								},
							},
						],
					},
				],
				bindings: [
					{
						id: "ada-at-company",
						issuer: "https://sign-in.example.test",
						subject: "ada@example.test",
						audience: "rrflow",
						principal_id: "ada",
						disabled: false,
					},
				],
				issuers: [
					{
						id: "company-sign-in",
						issuer: "https://sign-in.example.test",
						audience: "rrflow",
						key_id: "key-2026",
						not_before_unix_ms: 1,
						expires_at_unix_ms: 4000000000000,
						disabled: false,
					},
				],
			};
			// What the engine answers a change with: the next revision, or its refusal.
			const changedAccess = (request: any) => {
				if (request.expected_revision !== accessSnapshot.revision) {
					throw new Error(
						`access is at revision ${accessSnapshot.revision}, not ${request.expected_revision}; read it again before changing it`,
					);
				}
				const next = JSON.parse(JSON.stringify(accessSnapshot));
				issuedKeys.length = 0;
				for (const change of request.changes) {
					const principal = next.principals.find(
						(entry: any) => entry.id === change.principal_id,
					);
					if (change.change === "put_role") {
						next.roles = [
							...next.roles.filter((role: any) => role.id !== change.role.id),
							{ inherits: [], ...change.role },
						].sort((left: any, right: any) => left.id.localeCompare(right.id));
					} else if (change.change === "remove_role") {
						next.roles = next.roles.filter((role: any) => role.id !== change.role_id);
					} else if (change.change === "add_principal") {
						next.principals = [
							...next.principals,
							{
								credential_revision: 1,
								not_before_unix_ms: 5,
								expires_at_unix_ms: 18446744073709552000,
								disabled: false,
								role_ids: [],
								grants: [],
								...change.principal,
							},
						].sort((left: any, right: any) => left.id.localeCompare(right.id));
						issuedKeys.push(change.principal.id);
					} else if (change.change === "remove_principal") {
						next.principals = next.principals.filter(
							(entry: any) => entry.id !== change.principal_id,
						);
					} else if (change.change === "rotate_credential") {
						principal.credential_revision += 1;
						issuedKeys.push(change.principal_id);
					} else if (change.change === "set_password") {
						principal.has_password = true;
						principal.credential_revision += 1;
					} else if (change.change === "clear_password") {
						principal.has_password = false;
						principal.credential_revision += 1;
					} else if (change.change === "set_principal_roles") {
						principal.role_ids = change.role_ids;
					} else if (change.principal_id === "ada" && change.disabled) {
						throw new Error(
							"the change would leave its author unable to administer access",
						);
					} else {
						principal.disabled = change.disabled;
					}
				}
				next.revision += 1;
				return next;
			};
			const atFunctionRevision = (expected: number) => {
				if (expected !== functionCatalogue.revision) {
					throw new Error(
						`the function catalogue is at revision ${functionCatalogue.revision}, not ${expected}; read it again before changing it`,
					);
				}
			};
			let commits = 0;
			// The Explorer's tables: two documents, the relation between them and a place.
			const explorerSchema = {
				known_at_cursor: 27,
				read_manifest_sha256: "a".repeat(64),
				schema_revision: 1,
				truncated: false,
				tables: [
					{
						name: "document",
						model: "relational",
						mode: "strict",
						properties: {
							record: {
								properties: {
									title: { value_type: "string", required: true },
									group: { value_type: "string", required: true },
								},
								allow_additional_properties: false,
							},
						},
						additional_properties: false,
					},
					{
						name: "links_to",
						model: "graph_relation",
						mode: "strict",
						properties: {
							relation: { from: ["document"], to: ["document"], properties: {} },
						},
						additional_properties: false,
					},
					{
						name: "location",
						model: "geo",
						mode: "schemaless",
						properties: {},
						additional_properties: true,
					},
				],
			};
			const explorerRows = (query: string) => {
				const at = { valid_from: "1000" };
				const documents = [
					{ id: "ada", kind: "document", title: "Ada", group: "one", ...at },
					{ id: "alan", kind: "document", title: "Alan", group: "two", ...at },
				];
				const link = {
					id: "ada--alan",
					kind: "links_to",
					from_kind: "document",
					from_id: "ada",
					to_kind: "document",
					to_id: "alan",
					...at,
				};
				const only = query.match(/WHERE id = "([^"]+)"/)?.[1];
				const end = query.match(
					/WHERE (from|to)_kind = "document" AND (?:from|to)_id = "([^"]+)"/,
				);
				if (query.startsWith("FROM record:document"))
					return documents
						.filter((row) => !only || row.id === only)
						.map((row) => ({ identity: `record:document:${row.id}`, values: row }));
				if (query.startsWith("FROM relation:links_to"))
					return (
						end
							? link[`${end[1]}_id` as "from_id"] === end[2]
							: !only || only === link.id
					)
						? [{ identity: "relation:links_to:ada--alan", values: link }]
						: [];
				if (query.startsWith("FROM geo:location"))
					return [
						{
							identity: "geo:location:office",
							values: {
								id: "office",
								kind: "location",
								subject_kind: "document",
								subject_id: "ada",
								field: "office",
								geometry_kind: "point",
								longitude: "-73",
								latitude: "40",
								...at,
							},
						},
					];
				return null;
			};
			// The Explorer's count and its ordered pages, applied as the engine does.
			const explorerPage = (
				query: string,
				rows: { identity: string; values: Record<string, string> }[],
			) => {
				if (/ PROJECT COUNT\(\*\)$/.test(query)) {
					return [
						{ identity: "aggregate:count", values: { count: String(rows.length) } },
					];
				}
				const keys = (query.match(/ ORDER BY (.+?) LIMIT /)?.[1] ?? "")
					.split(", ")
					.filter(Boolean)
					.map((key) => ({
						field: key.split(" ")[0],
						descending: key.includes(" DESC"),
					}));
				const ordered = [...rows].sort((a, b) => {
					for (const { field, descending } of keys) {
						const order = (a.values[field] ?? "").localeCompare(b.values[field] ?? "");
						if (order) return descending ? -order : order;
					}
					return a.identity.localeCompare(b.identity);
				});
				const limit = Number(query.match(/ LIMIT (\d+)/)?.[1] ?? ordered.length);
				const offset = Number(query.match(/ OFFSET (\d+)$/)?.[1] ?? 0);
				return ordered.slice(offset, offset + limit);
			};
			const isExplorerRead = (query: string) =>
				/^FROM (record:document|relation:links_to|geo:location) /.test(query) &&
				/ PROJECT COUNT\(\*\)$| LIMIT \d+ OFFSET \d+$|WHERE id = |WHERE (from|to)_kind = /.test(
					query,
				);
			const profileSessions: Record<string, Record<string, unknown> | null> = {};
			let deferReads = false;
			const deferred: { command: string; resolve: (value: unknown) => void }[] = [];
			const calls: string[] = [];
			const service = (instance: string) => ({
				implementation: "rrflow",
				implementation_version: "1.0.0",
				instance,
				deployment_form: "single_node_server",
				storage_profile: "rrflow_kv",
				endpoint_presentation: "loopback_http_websocket",
				installed_engram: null,
				configuration_revision: 1,
				configuration_sha256: "c".repeat(64),
				capabilities: [],
			});
			const profileInstances: Record<string, string> = {
				[profileA.split("/")[2]]: "diagnostic-profile-a",
				[profileB.split("/")[2]]: "diagnostic-profile-b",
			};
			const makeSession = (profile: string, timestamp: number) => {
				const instance = profileInstances[profile] ?? "diagnostic-profile-a";
				return {
					endpoint:
						instance === "diagnostic-profile-b"
							? "http://localhost:9478"
							: "http://localhost:9477",
					instance,
					principal: "diagnostic-test",
					connected_at_unix_ms: timestamp,
					session: { idle_timeout_ms: 60000, absolute_timeout_ms: 3600000 },
					service: service(instance),
				};
			};
			Object.assign(window, {
				__diagnosticCaptureTest: {
					calls: () => calls,
					queryRequests: () => queryRequests,
					liveRequests: () => liveRequests,
					changeRequests: () => changeRequests,
					documentationRequests: () => documentationRequests,
					functionRequests: () => functionRequests,
					programRequests: () => programRequests,
					accessRequests: () => accessRequests,
					commits: () => commits,
					showFlight: () => {
						showFlight = true;
					},
					makeUnreachable: () => {
						unreachable = true;
					},
					sendBoundedGraph: () => {
						boundedGraph = true;
						liveHead = 40;
					},
					commitWhileClosed: () => {
						liveNodeCommitted = true;
						liveHead = 8;
					},
					commitLiveChange: (clustered = false) => {
						liveNodeCommitted = true;
						liveHead = Math.max(liveHead, 8);
						liveGraphClustered = clustered;
						liveChannel?.onmessage({
							event: "changes",
							from_cursor: 7,
							through_cursor: 8,
							page: {
								changes: [
									{ cursor: 8, mutation: { target: "document:live-node" } },
								],
							},
						});
					},
					showEmptyAndError: () => {
						emptyGraph = true;
						failStorage = true;
					},
					failJobList: () => {
						failJobList = true;
					},
					setHandshakeInstance: (instance: string) => {
						handshakeInstance = instance;
					},
					sessionTimestamp: (profile: string) =>
						(profileSessions[profile]?.connected_at_unix_ms as number | undefined) ??
						null,
					sessionInstance: (profile: string) =>
						(profileSessions[profile]?.instance as string | undefined) ?? null,
					defer: () => {
						calls.length = 0;
						deferReads = true;
					},
					pending: () => deferred.length,
					pendingCommands: () => deferred.map((item) => item.command),
					resolve: async (prefix: string) => {
						deferReads = false;
						for (const item of deferred.splice(0)) {
							if (item.command === "rrd_capabilities")
								item.resolve({
									...service(`${prefix}-instance`),
									implementation: prefix,
									configuration_revision: 99,
								});
							else if (item.command === "rrd_database")
								item.resolve({
									observed_at_unix_ms: 1,
									graph: {
										valid_at_unix_ms: 1,
										known_at_cursor: 99,
										nodes: Array.from({ length: 99 }, (_, index) => ({
											id: `${prefix}-${index}`,
											kind: "document",
											key: `${index}`,
											label: `${prefix} ${index}`,
											properties: {},
											cluster: 0,
										})),
										edges: Array.from({ length: 98 }, (_, index) => ({
											id: `${prefix}-edge-${index}`,
											kind: "links_to",
											from: `${prefix}-${index}`,
											to: `${prefix}-${index + 1}`,
										})),
										clusters: [],
									},
								});
							else if (item.command === "rrd_storage")
								item.resolve({
									runtime_cursor: 99,
									physical: {
										profile: prefix,
										observed_at_unix_ms: 1,
										evidence_level: "process-local",
										headline: [],
										groups: [],
									},
								});
							else
								item.resolve({
									collections: Array.from({ length: 97 }, () => ({
										vectors: [],
									})),
								});
						}
						await Promise.resolve();
						await new Promise<void>((done) => requestAnimationFrame(() => done()));
						await new Promise<void>((done) => requestAnimationFrame(() => done()));
					},
				},
			});
			Object.defineProperty(window, "__TAURI_INTERNALS__", {
				configurable: true,
				value: {
					transformCallback: () => callbackId++,
					invoke: async (
						command: string,
						args: {
							profile?: string;
							request?: { instance?: string; action?: string; query?: string };
							endpoint?: string;
							path?: string;
						},
					) => {
						const profile = args.profile ?? "";
						calls.push(`${command}:${profile}`);
						if (command === "rrd_session") {
							if (!(profile in profileSessions))
								profileSessions[profile] = makeSession(profile, connectedAt++);
							return profileSessions[profile];
						}
						if (command === "rrd_disconnect") {
							profileSessions[profile] = null;
							return null;
						}
						if (command === "rrd_connect") {
							const typed = args.request?.password_sign_in;
							if (typed && typed.password !== "correct horse battery") {
								throw new Error(
									"RRD refused the request: principal credential was rejected",
								);
							}
							const instance = args.request?.instance ?? "diagnostic-profile-a";
							const endpoint =
								instance === "diagnostic-profile-b"
									? "http://localhost:9478"
									: "http://localhost:9477";
							profileSessions[profile] = {
								...makeSession(instance, connectedAt++),
								endpoint,
								instance,
								service: service(instance),
								...(typed ? { principal: typed.principal } : {}),
							};
							return profileSessions[profile];
						}
						if (command === "rrd_public_request" && unreachable)
							throw new Error(
								"RRD transport failed: RRD HTTP request failed: error sending request for url (http://localhost:9477/v1/health/live)",
							);
						if (command === "rrd_public_request") {
							const path = args.path ?? "";
							const instanceId = args.endpoint?.endsWith(":9478")
								? "diagnostic-profile-b"
								: handshakeInstance;
							const payload =
								path === "/v1/schema/endpoints"
									? catalogue
									: path === "/v1/health/live"
										? { observed_at_unix_ms: 1 }
										: path === "/v1/health/ready"
											? {
													observed_at_unix_ms: 2,
													claim_sequence: 3,
													runtime_cursor: 4,
													backend: "rrflow_kv",
												}
											: {
													protocol: "rrd",
													protocol_version: 1,
													implementation: "rrflow",
													implementation_version: "1.0.0",
													deployment: {
														contract_version: 1,
														deployment_form: "single_node_server",
														storage_profile: "rrflow_kv",
														endpoint_presentation:
															"loopback_http_websocket",
													},
													configuration: {
														format_version: 1,
														revision: 1,
														configuration_sha256: "b".repeat(64),
													},
													instance: {
														kind: "instance",
														id: instanceId,
													},
													capabilities,
													product_capabilities: {},
												};
							return {
								protocol: "rrd",
								protocol_version: 1,
								request_id: `native-${path}`,
								operation_id: `native-${path}`,
								outcome: { status: "ok", payload },
							};
						}
						if (command === "rrd_attunement") {
							const profileB = profileInstances[profile] === "diagnostic-profile-b";
							const snapshot = (profileB ? "d" : "a").repeat(64);
							const job = profileB ? "job-b" : "job-a";
							if (args.request?.action === "list" && failJobList)
								throw new Error("storage conflict: control state changed");
							if (args.request?.action === "list")
								return {
									kind: "page",
									page: {
										jobs: [{ job_id: job, ...finishedPass }],
										next_after_job_id: null,
									},
								};
							return {
								kind: "snapshot",
								snapshot: {
									status: {
										job: {
											id: job,
											checkpoints: [
												{
													phase: "inventory",
													output_sha256: snapshot,
													coordinates: { runtime_cursor: "27" },
													committed_at_unix_ms: "1000",
												},
											],
										},
									},
								},
							};
						}
						if (command === "rrd_schema") return explorerSchema;
						if (command === "rrd_documentation") {
							documentationRequests.push(args.request);
							return documented;
						}
						if (command === "rrd_session_permissions") {
							return sessionActions === null
								? { enforced: false, revision: 0, grants: [] }
								: {
										enforced: true,
										revision: accessSnapshot.revision,
										principal_id: "ada",
										grants: sessionActions.map((action) => ({
											action,
											resource_prefix: instancePrefix,
										})),
									};
						}
						if (command === "rrd_access")
							return JSON.parse(JSON.stringify(accessSnapshot));
						if (command === "rrd_access_set_password") {
							// The native layer makes the verifier; the engine sees only that.
							const request = args.request as any;
							accessRequests.push({ command, request });
							if (new TextEncoder().encode(request.password).length < 12) {
								throw new Error("a password is 12 to 1024 bytes long");
							}
							const next = changedAccess({
								expected_revision: request.expected_revision,
								changes: [
									{ change: "set_password", principal_id: request.principal_id },
								],
							});
							if (request.apply) Object.assign(accessSnapshot, next);
							return { applied: request.apply, access: next };
						}
						if (command === "rrd_access_preview" || command === "rrd_access_apply") {
							const request = args.request as any;
							accessRequests.push({ command, request });
							const next = changedAccess(request);
							if (command === "rrd_access_apply") Object.assign(accessSnapshot, next);
							return command === "rrd_access_apply"
								? {
										applied: true,
										access: next,
										issued: issuedKeys.map((principal_id) => ({
											principal_id,
											credential_revision: next.principals.find(
												(entry: any) => entry.id === principal_id,
											).credential_revision,
											credential: `${principal_id.length}f`
												.repeat(32)
												.slice(0, 64),
										})),
									}
								: { applied: false, access: next };
						}
						if (command === "rrd_functions") return functionsView();
						if (command === "rrd_function_save") {
							const request = args.request as any;
							functionRequests.push({ command, request });
							atFunctionRevision(request.expected_revision);
							if (request.source.includes("refuse me")) {
								throw new Error(
									"the engine contract refuses this function: bad source",
								);
							}
							const earlier = functionCatalogue.functions.find(
								(entry) => entry.id === request.id,
							);
							const written = {
								id: request.id,
								revision: (earlier?.revision ?? 0) + 1,
								description: request.description || null,
								runtime: "java_script_es2020",
								source: request.source,
								artifact_sha256: "3".repeat(64),
								artifact_bytes: request.source.length,
								input_shape: request.input_shape,
								output_shape: request.output_shape,
								limits: request.limits,
								definition_sha256: String(functionCatalogue.revision + 1)
									.repeat(64)
									.slice(0, 64),
							};
							functionCatalogue.functions = [
								...functionCatalogue.functions.filter(
									(entry) => entry.id !== request.id,
								),
								written,
							];
							functionCatalogue.revision += 1;
							return functionsView();
						}
						if (command === "rrd_function_bind" || command === "rrd_function_unbind") {
							const { expected_revision, ...binding } = args.request as any;
							functionRequests.push({ command, request: args.request as any });
							atFunctionRevision(expected_revision);
							if (binding.kind === "refuse-me") {
								throw new Error(
									"the engine contract refuses this function: no such table",
								);
							}
							const earlier = functionCatalogue.bindings.find(
								(entry) => entry.id === binding.id,
							);
							functionCatalogue.bindings = functionCatalogue.bindings.filter(
								(entry) => entry !== earlier,
							);
							if (command === "rrd_function_bind") {
								functionCatalogue.bindings.push({
									...binding,
									revision: (earlier?.revision ?? 0) + 1,
								});
							}
							functionCatalogue.revision += 1;
							return functionsView();
						}
						if (command === "rrd_function_remove") {
							const request = args.request as any;
							functionRequests.push({ command, request });
							atFunctionRevision(request.expected_revision);
							functionCatalogue.functions = functionCatalogue.functions.filter(
								(entry) => entry.id !== request.id,
							);
							functionCatalogue.revision += 1;
							return functionsView();
						}
						if (command === "rrd_function_run") {
							const request = args.request as any;
							functionRequests.push({ command, request });
							return {
								function_id: request.id,
								output: { ran: request.id, with: request.input },
								invocation_id: "invocation-1",
								catalogue_revision: functionCatalogue.revision,
								fuel_consumed: 0,
								interrupts_consumed: 12,
								receipt_sha256: "f".repeat(64),
							};
						}
						if (command === "rrd_change_preview") {
							const request = args.request as unknown as {
								mutations: Record<string, any>[];
							};
							changeRequests.push(request);
							return {
								handle: `change-${changeRequests.length}`,
								operation_sha256: "c".repeat(64),
								read_cursor: 27,
								mutations: request.mutations.map((mutation) => {
									const target = mutation.reference ?? mutation.target?.reference;
									return {
										operation: mutation.mutation,
										target: `${target.kind}:${target.id}`,
										subject: null,
										properties: Object.fromEntries(
											Object.entries(mutation.properties ?? {}).map(
												([name, value]: [string, any]) => [
													name,
													String(value.value),
												],
											),
										),
									};
								}),
								prospective: {
									valid_at_unix_ms: 1000,
									known_at_cursor: 27,
									schema_revision: 1,
									read_manifest_sha256: "d".repeat(64),
									selected_versions: 2,
									keys_examined: 3,
									entries: 3,
								},
								timeout_ms: 30000,
							};
						}
						if (command === "rrd_change_commit") {
							commits += 1;
							return {
								operation_sha256: "c".repeat(64),
								mutation_count: 1,
								first_claim_sequence: 1,
								last_claim_sequence: 1,
								runtime_commit_sha256: "e".repeat(64),
								first_runtime_cursor: 28,
								last_runtime_cursor: 28,
								idempotent_replay: false,
							};
						}
						if (command === "rrd_change_discard") return null;
						if (command === "rrd_query_program") {
							return runParameterProgram(args.request?.program ?? "");
						}
						if (
							command === "rrd_query" &&
							(args.request?.query ?? "").startsWith("FROM schema:parameter ")
						) {
							const typed = (value: string) =>
								value === "" ? { type: "null" } : { type: "string", value };
							return {
								rows: storedParameters.map((entry) => ({
									identity: `schema:parameter:${entry.parameter}`,
									// As the native layer answers: display text, where an
									// absent value reads "null", beside each typed value.
									values: Object.fromEntries(
										Object.entries(entry).map(([field, value]) => [
											field,
											value || "null",
										]),
									),
									typed: Object.fromEntries(
										Object.entries(entry).map(([field, value]) => [
											field,
											typed(value),
										]),
									),
								})),
							};
						}
						if (command === "rrd_query" && isExplorerRead(args.request?.query ?? "")) {
							const query = args.request?.query ?? "";
							queryRequests.push(args.request);
							const rows = explorerPage(query, explorerRows(query) ?? []).map(
								(row) => ({
									...row,
									typed: Object.fromEntries(
										Object.entries(row.values).map(([name, value]) => [
											name,
											name === "valid_from" || name === "count"
												? { type: "unsigned", value }
												: {
														type: name.endsWith("itude")
															? "decimal"
															: "string",
														value,
													},
										]),
									),
								}),
							);
							return {
								canonical_query: query,
								schema_revision: 1,
								output_bytes: 256,
								columns: [
									...new Set(rows.flatMap((row) => Object.keys(row.values))),
								].sort(),
								known_at_cursor: 27,
								rows,
								returned_rows: rows.length,
								truncated: false,
								keys_examined: rows.length,
								plan: { exact: true, candidates: [] },
								execution: {
									read_evidence: {
										point_reads: 0,
										range_scans: 1,
										keys_examined: rows.length,
										values_decoded: rows.length,
										decoded_bytes: 256,
										paths: [],
									},
									analysis: null,
								},
							};
						}
						if (command === "rrd_query") {
							queryRequests.push(args.request);
							const profileB = profileInstances[profile] === "diagnostic-profile-b";
							const snapshot = (profileB ? "d" : "a").repeat(64);
							const root = (profileB ? "e" : "b").repeat(64);
							const child = (profileB ? "f" : "c").repeat(64);
							const query = args.request?.query ?? "";
							const edge = (fromKind: string, from: string, to: string) => ({
								values: {
									from_kind: fromKind,
									from_id: from,
									to_kind: "source-tree-entry",
									to_id: to,
									relation_kind: "source-tree-contains",
									relation_id: `edge-${to}`,
								},
							});
							const rows = query.includes("START source-tree-snapshot:")
								? [edge("source-tree-snapshot", snapshot, root)]
								: query.includes("START source-tree-entry:")
									? [edge("source-tree-entry", root, child)]
									: [
											{
												values: {
													id: query.includes(child) ? child : root,
													path: query.includes(child)
														? profileB
															? "Profile B source"
															: "Profile A source"
														: "",
												},
											},
										];
							// Only the engine view reads at the head; inventory reads pin a checkpoint.
							const probe = query.includes(" KNOWN HEAD ");
							return {
								canonical_query: query,
								schema_revision: 1,
								output_bytes: 128,
								// The native client derives the columns from the rows, sorted.
								columns: [
									...new Set(rows.flatMap((row) => Object.keys(row.values))),
								].sort(),
								known_at_cursor: probe ? liveHead : 27,
								// The native client sends each value twice: as display
								// text and as the engine typed it.
								rows: rows.map((row, index) => ({
									identity: `record:document:row-${index}`,
									...row,
									typed: Object.fromEntries(
										Object.entries(row.values).map(([name, value]) => [
											name,
											{ type: "string", value },
										]),
									),
								})),
								returned_rows: rows.length,
								truncated: false,
								keys_examined: 2,
								plan: {
									exact: true,
									candidates: [
										{
											name: "kind_prefix",
											selected: true,
											exact: true,
											reason: "the kind bounds the key range",
										},
									],
								},
								execution: {
									read_evidence: {
										point_reads: 0,
										range_scans: 1,
										keys_examined: 2,
										values_decoded: 2,
										decoded_bytes: 128,
										paths: [],
									},
									analysis: null,
								},
							};
						}
						if (
							deferReads &&
							deferred.length < 4 &&
							[
								"rrd_capabilities",
								"rrd_database",
								"rrd_storage",
								"rrd_vector_collections",
							].includes(command)
						)
							return new Promise((resolve) => deferred.push({ command, resolve }));
						if (command === "rrd_capabilities") return service("diagnostic-profile-a");
						if (command === "rrd_live_open") {
							const request = (args as { request?: { stream?: { kind?: string } } })
								.request;
							liveRequests.push(request);
							if (request?.stream?.kind === "query") {
								// A followed query: its first result, then one row it adds.
								const channel = (
									args as unknown as {
										onEvent: { onmessage: (event: unknown) => void };
									}
								).onEvent;
								const added = {
									identity: "record:document:followed",
									values: { id: "followed" },
									typed: { id: { type: "string", value: "followed" } },
								};
								setTimeout(() => {
									channel.onmessage({
										event: "rows",
										from_cursor: liveHead,
										through_cursor: liveHead + 1,
										head_cursor: liveHead + 1,
										added: [added],
										updated: [],
										removed: [],
									});
								}, 50);
								return {
									handle: `live-query-${liveRequests.length}`,
									stream: "query",
									after_cursor: liveHead,
									result_identity_version: 1,
									first: {
										canonical_query: "followed",
										known_at_cursor: liveHead,
										schema_revision: 1,
										columns: ["id"],
										rows: [],
										returned_rows: 0,
										truncated: false,
										keys_examined: 0,
										output_bytes: 0,
										plan: { exact: true, candidates: [] },
										execution: {
											read_evidence: { paths: [] },
											returned_rows: 0,
											analysis: null,
										},
									},
								};
							}
							liveChannel = (
								args as unknown as {
									onEvent: { onmessage: (event: unknown) => void };
								}
							).onEvent;
							liveChannel.onmessage({
								event: "subscribed",
								reason: "opened",
								generation: 1,
								acknowledged_cursor: liveHead,
								head_cursor: liveHead,
							});
							return { handle: "live-1", stream: "changes" };
						}
						if (command === "rrd_live_close") return null;
						if (command === "rrd_database" && boundedGraph)
							return {
								observed_at_unix_ms: 4,
								runtime_cursor: 40,
								schema_revision: null,
								tables: [],
								models: [],
								sections: [],
								graph: {
									valid_at_unix_ms: 4,
									known_at_cursor: 40,
									nodes: [
										{
											id: "document:hub",
											kind: "document",
											key: "hub",
											label: "hub",
											properties: {},
											cluster: 0,
										},
									],
									edges: [],
									records_total: 40,
									relations_total: 39,
									clusters: [],
								},
							};
						if (command === "rrd_database" && liveNodeCommitted && liveGraphClustered)
							return {
								observed_at_unix_ms: 3,
								runtime_cursor: 9,
								schema_revision: null,
								tables: [],
								models: [],
								sections: [],
								graph: {
									valid_at_unix_ms: 3,
									known_at_cursor: 9,
									nodes: [
										["document:a1", 0],
										["document:a2", 0],
										["document:b1", 1],
										["document:b2", 1],
									].map(([id, cluster]) => ({
										id,
										kind: "document",
										key: id,
										label: id,
										properties: {},
										cluster,
									})),
									edges: [
										["e1", "document:a1", "document:a2"],
										["e2", "document:b1", "document:b2"],
									].map(([id, from, to]) => ({ id, kind: "links_to", from, to })),
									clusters: [
										{ id: 0, size: 2, anchor: "document:a1", label: "Alpha" },
										{ id: 1, size: 2, anchor: "document:b1", label: "Beta" },
									],
								},
							};
						if (command === "rrd_database" && liveNodeCommitted)
							return {
								observed_at_unix_ms: 2,
								runtime_cursor: 8,
								schema_revision: null,
								tables: [],
								models: [],
								sections: [],
								graph: {
									valid_at_unix_ms: 2,
									known_at_cursor: 8,
									nodes: ["stable-node", "live-node"].map((id) => ({
										id: `document:${id}`,
										kind: "document",
										key: id,
										label: id,
										properties: {},
										cluster: 0,
									})),
									edges: [],
									clusters: [],
								},
							};
						if (command === "rrd_database")
							return {
								observed_at_unix_ms: 1,
								runtime_cursor: 7,
								schema_revision: null,
								tables: [],
								models: [],
								sections: [],
								graph: {
									valid_at_unix_ms: 1,
									known_at_cursor: 7,
									nodes: emptyGraph
										? []
										: [
												{
													id: "stable-node",
													kind: "document",
													key: "stable-node",
													label: "Stable document",
													properties: {},
													cluster: 0,
												},
											],
									edges: [],
									clusters: [],
								},
							};
						if (command === "rrd_physical_storage" && failStorage)
							throw new Error("Storage unavailable");
						if (command === "rrd_physical_storage")
							return {
								profile: "stable-profile",
								observed_at_unix_ms: 1,
								evidence_level: "process-local",
								headline: [],
								groups: [],
							};
						if (command === "rrd_storage")
							return {
								observed_at_unix_ms: Date.now(),
								runtime_cursor: liveHead,
								change_head_cursor: liveHead,
								oldest_retained_cursor: 1,
								vector_artifacts: [],
								query_indexes: [],
								physical: {
									profile: "stable-profile",
									observed_at_unix_ms: 1,
									evidence_level: "process-local",
									headline: [],
									cold_tier: {
										enabled: true,
										pending: false,
										through_cursor: 5,
										files: 14,
										stopped: null,
									},
									groups: [
										{
											id: "sequences",
											label: "Sequences",
											notes: [],
											metrics: ["physical_sequence", "durable_sequence"].map(
												(id) => ({
													id,
													label: id,
													unit: "count",
													value: 100 + liveHead,
													limit: null,
													cumulative: false,
												}),
											),
										},
										{
											id: "rrflow_cld",
											label: "rrflowCLD cold tier",
											metrics: [
												{
													id: "files",
													label: "Published files",
													unit: "count",
													value: 14,
													limit: null,
													cumulative: false,
												},
											],
											notes: [
												"Files are a copy today: LSM space is not reclaimed yet.",
											],
										},
									],
								},
							};
						if (command === "rrd_vector_collections") return { collections: [] };
						if (command === "rrd_workbench_snapshot")
							return {
								scope: "session",
								after_cursor: 0,
								truncated: false,
								flights: showFlight
									? [
											{
												flight_id: "flight-test",
												status: "completed",
												provider: "observe",
												context_mode: "fresh",
												flight_cursor: 8,
												known_at_cursor: 8,
											},
										]
									: [],
							};
						if (command === "rrd_read_prompt_flight")
							return {
								flight_id: "flight-test",
								status: "completed",
								provider: "observe",
								context_mode: "fresh",
								prompt: "test",
								acceptance_marker: null,
								cohort_sha256: "a".repeat(64),
								created_at_unix_ms: 1,
								flight_cursor: 8,
								known_at_cursor: 8,
								event_count: 2,
								context_items: 0,
								context_output_bytes: 0,
								elapsed_ms: 5,
								events: [
									{
										ordinal: 1,
										at_unix_ms: 1,
										elapsed_ms: 2,
										stage: "accepted",
										label: "Request accepted",
										detail: "Recorded by engine",
									},
									{
										ordinal: 2,
										at_unix_ms: 2,
										elapsed_ms: 5,
										stage: "completed",
										label: "Observe finished",
										detail: "Recorded by engine",
									},
								],
							};
						throw new Error(`Unexpected command ${command}`);
					},
				},
			});
		},
		{
			profileA,
			profileB,
			catalogue: CATALOGUE,
			capabilities: CAPABILITIES,
			documented: DOCUMENTED,
			finishedPass: FINISHED_PASS,
		},
	);
	await page.getByRole("button", { name: "System", exact: true }).click();
	await expect(page).toHaveURL(/\/system\/instance$/);
	await expect(page.getByText("Session open", { exact: false })).toBeVisible();
	await page.getByRole("button", { name: "Reasoning", exact: true }).click();
	await page.getByRole("tab", { name: "Workbench", exact: true }).click();
	await expect(page).toHaveURL(new RegExp(`${profileA}/reasoning/workbench$`));
}
