import * as v from "valibot";

export const ProtocolSchema = v.union([v.literal("http"), v.literal("https")]);

/**
 * `instance.json`, served beside a hosted Connectome: the RRD profiles it
 * offers, each with an id, a name, the engine's address, the instance the
 * engine must say it is, and labels. A hosted page has no native process, so
 * these profiles show the engine's handshake, catalogue and API reference;
 * signing in needs the desktop app.
 */
export const InstanceConfigSchema = v.object({
	connections: v.optional(
		v.array(
			v.object({
				id: v.string(),
				name: v.string(),
				endpoint: v.optional(
					v.object({
						protocol: ProtocolSchema,
						host: v.string(),
					}),
				),
				runtimeInstance: v.optional(v.string()),
				labels: v.optional(v.array(v.string())),
			}),
		),
		[],
	),
});

export type InstanceConfig = v.InferOutput<typeof InstanceConfigSchema>;
