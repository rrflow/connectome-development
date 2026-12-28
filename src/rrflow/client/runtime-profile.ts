/**
 * The rules a saved RRD runtime profile has to meet before it is saved, the
 * same rules the native client applies when it opens the profile
 * (`src-tauri/src/rrd/transport.rs` `rrd_origin`, and `ssh_forward.rs`
 * `ForwardTarget::parse` and `validate_host`). Saving a profile the native
 * side would refuse only moves the refusal to the moment the project opens.
 */

import type { Connection, Endpoint } from "../../config/model/connection.ts";

export type EndpointProtocol = "http" | "https";

/** What a pasted address gives: the protocol, the host with its port, and any part dropped. */
export interface SplitEndpoint {
	protocol: EndpointProtocol;
	host: string;
	/** A path, query or fragment the address carried, which an RRD origin never has. */
	dropped: string;
}

const SCHEME = /^\s*([a-z][a-z0-9+.-]*):\/\//i;
const SSH_PART = /^[A-Za-z0-9_.-]+$/;

/**
 * Splits a pasted address such as `https://rrd.example.com:9477/v1/health`
 * into its protocol and host. Text with no `scheme://` is not an address to
 * split, and an address that is not HTTP or HTTPS is not an RRD endpoint.
 */
export function splitEndpoint(text: string): SplitEndpoint | null {
	const scheme = text.match(SCHEME)?.[1]?.toLowerCase();
	if (scheme !== "http" && scheme !== "https") return null;
	let url: URL;
	try {
		url = new URL(text.trim());
	} catch {
		return null;
	}
	if (!url.host) return null;
	const path = url.pathname === "/" ? "" : url.pathname;
	return { protocol: scheme, host: url.host, dropped: `${path}${url.search}${url.hash}` };
}

/** Whether a URL hostname names this machine: `localhost`, `127.0.0.0/8` or `::1`. */
export function isLoopbackHost(hostname: string): boolean {
	const host = hostname.toLowerCase();
	if (host === "localhost") return true;
	if (host === "[::1]") return true;
	const octets = host.split(".");
	return (
		octets.length === 4 &&
		octets[0] === "127" &&
		octets.every((octet) => /^\d{1,3}$/.test(octet) && Number(octet) <= 255)
	);
}

function originOf(protocol: string, hostname: string): URL | null {
	try {
		return new URL(`${protocol}://${hostname}`);
	} catch {
		return null;
	}
}

/** Why the native client would refuse this endpoint, or null when it accepts it. */
export function endpointProblem(protocol: string, hostname: string): string | null {
	const host = hostname.trim();
	if (!host) return "Enter the engine's host and port, such as localhost:9477.";
	if (protocol !== "http" && protocol !== "https") return "An RRD endpoint is HTTP or HTTPS.";
	if (host.includes("://")) return "Enter the host only; the protocol is chosen beside it.";
	const url = originOf(protocol, host);
	if (!url?.hostname) return "That is not a host the engine can be reached at.";
	if (url.username || url.password || url.search || url.hash || url.pathname !== "/") {
		return "Enter the host and port only, with no path, query or sign-in.";
	}
	if (protocol === "http" && !isLoopbackHost(url.hostname)) {
		return "Plain HTTP reaches only this machine (localhost, 127.x or ::1). Use HTTPS for an engine on another machine, or an SSH host.";
	}
	return null;
}

/** Whether HTTPS is chosen for an engine on this machine, which RRD serves over plain HTTP by default. */
export function loopbackTls(protocol: string, hostname: string): boolean {
	const url = originOf(protocol, hostname.trim());
	return protocol === "https" && Boolean(url && isLoopbackHost(url.hostname));
}

/** Why the native client would refuse this SSH host for this endpoint, or null. */
export function sshProblem(sshHost: string, protocol: string, hostname: string): string | null {
	const parts = sshHost.split("@");
	if (
		sshHost.length > 255 ||
		parts.length > 2 ||
		parts.some((part) => !part || part.startsWith("-") || !SSH_PART.test(part))
	) {
		return "An SSH host is a host alias from your SSH config, or user@host, with letters, digits, dot, dash and underscore only.";
	}
	const url = originOf(protocol, hostname.trim());
	if (protocol !== "http" || url?.hostname !== "127.0.0.1" || !url.port || url.port === "0") {
		return "Through SSH the endpoint is the engine's port on the other machine, written http://127.0.0.1:<port>.";
	}
	return null;
}

/** Every reason this runtime profile cannot be saved, in the order its fields appear. */
export function profileProblems(profile: Connection): string[] {
	const problems: string[] = [];
	if (!profile.name.trim()) problems.push("Give the project a name.");
	const { protocol, host: hostname } = profile.endpoint;
	const endpoint = endpointProblem(protocol, hostname);
	if (endpoint) problems.push(endpoint);
	const instance = profile.runtimeInstance;
	if (instance !== undefined && instance.trim() !== instance) {
		problems.push("The expected instance ID has spaces at its start or end.");
	}
	if (profile.runtimeSshHost) {
		const ssh = sshProblem(profile.runtimeSshHost, protocol, hostname);
		if (ssh) problems.push(ssh);
	}
	return problems;
}

/** Every reason this control-plane profile cannot be saved, in the order its fields appear. */
function controlPlaneProblems(profile: Connection): string[] {
	const problems: string[] = [];
	if (!profile.name.trim()) problems.push("Give the control plane a name.");
	if (!profile.endpoint.host.trim()) problems.push("Enter the control-plane host.");
	if (!profile.controlToken) problems.push("Enter the enterprise access token.");
	return problems;
}

/** Every reason this connection, of whichever kind, cannot be saved. */
export const connectionProblems = (connection: Connection): string[] =>
	connection.target === "control-plane"
		? controlPlaneProblems(connection)
		: profileProblems(connection);

/** The engine a profile reaches: a change to any part means the open session belongs to the old one. */
export function reachChanged(before: Connection, after: Connection): boolean {
	return (
		before.endpoint.protocol !== after.endpoint.protocol ||
		before.endpoint.host !== after.endpoint.host ||
		(before.runtimeInstance ?? "") !== (after.runtimeInstance ?? "") ||
		(before.runtimeSshHost ?? "") !== (after.runtimeSshHost ?? "")
	);
}

/** The origin a profile's endpoint names, such as `http://localhost:9477`. */
export function endpointUrl(endpoint: Endpoint): string {
	return `${endpoint.protocol}://${endpoint.host}`;
}

/** A name no saved profile has: `Name copy`, then `Name copy 2`, and so on. */
export function copyName(name: string, taken: readonly string[]): string {
	const names = new Set(taken);
	const base = `${name} copy`;
	if (!names.has(base)) return base;
	let index = 2;
	while (names.has(`${base} ${index}`)) index += 1;
	return `${base} ${index}`;
}

/**
 * A second profile with the same settings under a new id and name. The copy
 * keeps its saved query tabs and layout; its query history starts empty,
 * because that history records what was run through the original.
 */
export function duplicateProfile(
	connection: Connection,
	taken: readonly string[],
	id: string,
): Connection {
	return {
		...structuredClone(connection),
		id,
		name: copyName(connection.name, taken),
		queryHistory: [],
	};
}
