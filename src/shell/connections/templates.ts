import type { Connection, Template } from "../../config/model/connection.ts";
import type { ServedEngram } from "../../rrflow/projects/served.ts";

/**
 * Connection templates over the RRD profile: the engine's address, and the
 * runtime fields a project opens with (expected instance, SSH host, project
 * folder, operator credential file). A credential is kept as a path only; the
 * native process reads the file.
 */

/** The template a connection's details make. */
export function templateOf(details: Connection, id: string): Template {
	return {
		id,
		name: details.name,
		icon: details.icon,
		endpoint: { ...details.endpoint },
		labels: details.labels?.length ? [...details.labels] : undefined,
		runtimeInstance: details.runtimeInstance || undefined,
		runtimeSshHost: details.runtimeSshHost || undefined,
		runtimeProject: details.runtimeProject || undefined,
		runtimeCredential: details.runtimeCredential || undefined,
	};
}

/** Fills a connection being created or edited from a template, which is always of an engine. */
export function applyTemplate(draft: Connection, template: Template): void {
	draft.target = "runtime";
	draft.controlToken = undefined;
	draft.name = template.name;
	draft.icon = template.icon;
	draft.labels = template.labels ? [...template.labels] : undefined;
	draft.endpoint = { ...template.endpoint };
	draft.runtimeInstance = template.runtimeInstance;
	draft.runtimeSshHost = template.runtimeSshHost;
	draft.runtimeProject = template.runtimeProject;
	draft.runtimeCredential = template.runtimeCredential;
}

/** The template for the engram this desktop serves: its address, instance, project and credential file. */
export function servedTemplate(served: ServedEngram): Template {
	const secure = served.endpoint.startsWith("https://");
	return {
		id: "_localhost",
		name: "Served engram",
		icon: 0,
		endpoint: {
			protocol: secure ? "https" : "http",
			host: served.endpoint.replace(/^https?:\/\//, "").replace(/\/+$/, ""),
		},
		runtimeInstance: served.instance,
		runtimeProject: served.project,
		runtimeCredential: served.credential_path,
	};
}
