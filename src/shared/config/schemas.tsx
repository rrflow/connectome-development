import * as v from "valibot";

export const ProtocolSchema = v.union([v.literal("http"), v.literal("https")]);

export const InstanceConfigSchema = v.object({
	connections: v.optional(
		v.array(
			v.object({
				id: v.string(),
				name: v.string(),
				authentication: v.optional(
					v.object({
						protocol: ProtocolSchema,
						hostname: v.string(),
					}),
				),
			}),
		),
		[],
	),
});

export type InstanceConfig = v.InferOutput<typeof InstanceConfigSchema>;
