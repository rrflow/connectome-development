/**
 * One documented request, printed in each language RRFlow ships a client for.
 *
 * The request itself comes from the native layer, which builds it from the
 * engine contract's own types (`rrd_documentation`). Nothing here decides a
 * field, a path or an operation: this file only prints. The curl example
 * sends the whole request body; each SDK example passes the payload, because
 * the SDK writes the envelope around it.
 */
import type { ExampleLanguage } from "~/shared/config/example-languages";
import type { RrdDocumentedCall } from "./documented-calls.ts";
import {
	dotnetOperation,
	type ExampleTarget,
	goOperation,
	javaOperation,
	pathParameters,
} from "./operation-examples.ts";

const json = (value: unknown) => JSON.stringify(value, null, 2);
/** `text` with every line after the first indented by `indent`. */
const hanging = (text: string, indent: string) => text.split("\n").join(`\n${indent}`);

/** What a reader fills in for a path parameter, and where it comes from. */
const PARAMETER_SOURCE: Record<string, string> = {
	transaction: "transaction_id from the begin request's answer",
};

function parameterNotes(call: RrdDocumentedCall, comment: string): string[] {
	return pathParameters(call.path).map(
		(name) => `${comment} <${name}> is the ${PARAMETER_SOURCE[name] ?? name}.`,
	);
}

function curl(call: RrdDocumentedCall, target: ExampleTarget): string {
	const path = call.path.replace(/\{([a-z_]+)\}/g, (_, name: string) => `$${name.toUpperCase()}`);
	const lines = [
		`curl -s -X ${call.method.toUpperCase()} "${target.endpoint}${path}"`,
		'  -H "Content-Type: application/json"',
	];
	if (call.authentication === "session_bearer") {
		lines.push('  -H "X-RRD-Session: $SESSION"', '  -H "Authorization: Bearer $TOKEN"');
	} else if (call.authentication === "api_key") {
		lines.push('  -H "X-RRD-Principal: $PRINCIPAL"', '  -H "Authorization: ApiKey $API_KEY"');
	}
	lines.push("  --data @- <<'JSON'");
	const notes = pathParameters(call.path).map(
		(name) => `# $${name.toUpperCase()} is the ${PARAMETER_SOURCE[name] ?? name}.`,
	);
	return [...notes, lines.join(" \\\n"), json(call.envelope), "JSON"].join("\n");
}

function typescript(call: RrdDocumentedCall, target: ExampleTarget): string {
	const options: string[] = [];
	if (call.authentication === "session_bearer") options.push("session");
	if (call.authentication === "api_key")
		options.push('apiKey: { principalId: "<principal>", credential: "<api key>" }');
	if (call.mutation) options.push('idempotencyKey: "<unique key>"');
	if (call.envelope.context.deadline_unix_ms !== undefined)
		options.push("deadlineUnixMs: Date.now() + 300_000");
	const parameters = pathParameters(call.path);
	if (parameters.length > 0)
		options.push(
			`pathParameters: { ${parameters.map((name) => `${name}: "<${name}>"`).join(", ")} }`,
		);
	return [
		'import { RrdClient } from "@rrflow/rrd-client";',
		"",
		`const client = new RrdClient({ baseUrl: "${target.endpoint}", instance: "${target.instance}" });`,
		...(call.authentication === "session_bearer"
			? ["// session comes from client.createSession(...)."]
			: []),
		...parameterNotes(call, "//"),
		`const result = await client.call("${call.operation}", ${json(call.envelope.payload)}, { ${options.join(", ")} });`,
	].join("\n");
}

function python(call: RrdDocumentedCall, target: ExampleTarget): string {
	const options: string[] = [];
	if (call.authentication === "session_bearer") options.push("session=session");
	if (call.authentication === "api_key")
		options.push('principal_id="<principal>", api_key="<api key>"');
	if (call.mutation) options.push('idempotency_key="<unique key>"');
	if (call.envelope.context.deadline_unix_ms !== undefined)
		options.push("deadline_unix_ms=int(time.time() * 1000) + 300_000");
	const parameters = pathParameters(call.path);
	if (parameters.length > 0)
		options.push(
			`path_parameters={${parameters.map((name) => `"${name}": "<${name}>"`).join(", ")}}`,
		);
	const deadline = call.envelope.context.deadline_unix_ms !== undefined;
	return [
		"import json",
		...(deadline ? ["import time"] : []),
		"from rrd_client import RequestOptions, RrdClient",
		"",
		`client = RrdClient("${target.endpoint}", "${target.instance}")`,
		...(call.authentication === "session_bearer"
			? ["# session comes from client.create_session(...)."]
			: []),
		...parameterNotes(call, "#"),
		`payload = json.loads(r"""${json(call.envelope.payload)}""")`,
		`result = client.call("${call.operation}", payload, RequestOptions(${options.join(", ")}))`,
	].join("\n");
}

function go(call: RrdDocumentedCall, target: ExampleTarget): string {
	const options: string[] = [];
	if (call.authentication === "session_bearer") options.push("Session: session");
	if (call.authentication === "api_key")
		options.push(
			'APIKey: &rrd.APIKeyCredentials{PrincipalID: "<principal>", Credential: "<api key>"}',
		);
	if (call.mutation) options.push('IdempotencyKey: "<unique key>"');
	const deadline = call.envelope.context.deadline_unix_ms !== undefined;
	if (deadline) options.push("Deadline: time.Now().Add(5 * time.Minute)");
	const parameters = pathParameters(call.path);
	if (parameters.length > 0)
		options.push(
			`PathParameters: map[string]string{${parameters.map((name) => `"${name}": "<${name}>"`).join(", ")}}`,
		);
	return [
		"import (",
		'\t"encoding/json"',
		...(deadline ? ['\t"time"'] : []),
		"",
		'\trrd "github.com/rrflow/rrflow/sdks/go"',
		")",
		"",
		`client, err := rrd.NewClient(rrd.Config{BaseURL: "${target.endpoint}", Instance: "${target.instance}"})`,
		"// ctx is a context.Context.",
		...(call.authentication === "session_bearer"
			? ["// session comes from client.CreateSession(...)."]
			: []),
		...parameterNotes(call, "//"),
		`payload := json.RawMessage(\`${json(call.envelope.payload)}\`)`,
		`result, err := client.Call(ctx, rrd.${goOperation(call.operation)}, payload, rrd.RequestOptions{${options.join(", ")}})`,
	].join("\n");
}

function java(call: RrdDocumentedCall, target: ExampleTarget): string {
	const parameters = pathParameters(call.path);
	const pathMap =
		parameters.length > 0
			? `Map.of(${parameters.map((name) => `"${name}", "<${name}>"`).join(", ")})`
			: "Map.of()";
	const key = call.mutation ? '"<unique key>"' : "null";
	const hasDeadline = call.envelope.context.deadline_unix_ms !== undefined;
	const deadline = hasDeadline ? "Instant.now().plusSeconds(300)" : "null";
	const session = call.authentication === "session_bearer" ? "session" : "null";
	let options = `new RequestOptions(null, null, ${key}, ${deadline}, ${pathMap}, null, ${session}, null)`;
	if (call.authentication === "api_key")
		options += '\n        .withApiKey("<principal>", "<api key>")';
	return [
		"import io.rrflow.rrd.OperationId;",
		"import io.rrflow.rrd.RequestOptions;",
		"import io.rrflow.rrd.RrdClient;",
		...(hasDeadline ? ["import java.time.Instant;"] : []),
		"import java.util.Map;",
		"import tools.jackson.databind.JsonNode;",
		"import tools.jackson.databind.ObjectMapper;",
		"",
		`RrdClient client = new RrdClient("${target.endpoint}", "${target.instance}");`,
		...(call.authentication === "session_bearer"
			? ["// session comes from client.createSession(...)."]
			: []),
		...parameterNotes(call, "//"),
		`JsonNode payload = new ObjectMapper().readTree("""`,
		`    ${hanging(json(call.envelope.payload), "    ")}`,
		`    """);`,
		`JsonNode result = client.call(OperationId.${javaOperation(call.operation)}, payload, ${options});`,
	].join("\n");
}

function dotnet(call: RrdDocumentedCall, target: ExampleTarget): string {
	const options: string[] = [];
	if (call.authentication === "session_bearer") options.push("Session = session");
	if (call.authentication === "api_key")
		options.push('ApiKey = new ApiKeyCredentials("<principal>", "<api key>")');
	if (call.mutation) options.push('IdempotencyKey = "<unique key>"');
	if (call.envelope.context.deadline_unix_ms !== undefined)
		options.push("Deadline = DateTimeOffset.UtcNow.AddMinutes(5)");
	const parameters = pathParameters(call.path);
	if (parameters.length > 0)
		options.push(
			`PathParameters = new Dictionary<string, string> { ${parameters.map((name) => `["${name}"] = "<${name}>"`).join(", ")} }`,
		);
	return [
		"using System.Text.Json.Nodes;",
		// The package is Rrflow.Rrd.Client; its namespace is Rrflow.Rrd.
		"using Rrflow.Rrd;",
		"",
		`using var client = new RrdClient(new RrdClientOptions { BaseUri = new Uri("${target.endpoint}"), Instance = "${target.instance}" });`,
		...(call.authentication === "session_bearer"
			? ["// session comes from client.CreateSessionAsync(...)."]
			: []),
		...parameterNotes(call, "//"),
		`var payload = JsonNode.Parse("""`,
		`    ${hanging(json(call.envelope.payload), "    ")}`,
		`    """);`,
		`var result = await client.CallAsync(OperationId.${dotnetOperation(call.operation)}, payload, new RequestOptions { ${options.join(", ")} });`,
	].join("\n");
}

/** One example per language for a documented request against `target`. */
export function requestExamples(
	call: RrdDocumentedCall,
	target: ExampleTarget,
): Record<ExampleLanguage, string> {
	return {
		cli: curl(call, target),
		js: typescript(call, target),
		py: python(call, target),
		go: go(call, target),
		java: java(call, target),
		csharp: dotnet(call, target),
	};
}
