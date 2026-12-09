/**
 * The languages RRFlow ships a client for, in which the API reference and the
 * table guide show their examples, and where each one's own reference lives in
 * the engine's repository. One list, read by the documentation views and by
 * the command palette's language commands.
 */
export type ExampleLanguage = "cli" | "js" | "py" | "go" | "java" | "csharp";

/** The engine's public repository, which owns every reference linked from here. */
export const ENGINE_DOCS = "https://github.com/rrflow/rrflow-development/blob/main";

export const EXAMPLE_LANGUAGES: {
	value: ExampleLanguage;
	label: string;
	title: string;
	/** The engine's reference for this client, under {@link ENGINE_DOCS}. */
	docs: string;
}[] = [
	{
		value: "cli",
		label: "CLI",
		title: "curl",
		docs: "docs/reference/protocol/public-contract.md",
	},
	{
		value: "js",
		label: "TypeScript",
		title: "TypeScript",
		docs: "docs/reference/sdk/typescript.md",
	},
	{ value: "py", label: "Python", title: "Python", docs: "docs/reference/sdk/python.md" },
	{ value: "go", label: "Go", title: "Go", docs: "docs/reference/sdk/go.md" },
	{ value: "java", label: "Java", title: "Java", docs: "docs/reference/sdk/java.md" },
	{ value: "csharp", label: ".NET", title: "C#", docs: "docs/reference/sdk/dotnet.md" },
];

/** The engine's own references a reader may want beyond this view. */
export const ENGINE_REFERENCES: { label: string; description: string; docs: string }[] = [
	{
		label: "RRFlow reference",
		description: "Everything the engine documents, from its protocol to its storage.",
		docs: "docs/reference/README.md",
	},
	{
		label: "rrflowQL",
		description: "The query language: reading, writing, transactions, joins and live queries.",
		docs: "docs/reference/query/README.md",
	},
	{
		label: "Clients and SDKs",
		description: "Every supported client, and building against a local rrflowDB.",
		docs: "docs/reference/sdk/README.md",
	},
];

/** A saved documentation language RRFlow has no client for falls back to curl. */
export function exampleLanguage(saved: string | undefined): ExampleLanguage {
	return EXAMPLE_LANGUAGES.some((language) => language.value === saved)
		? (saved as ExampleLanguage)
		: "cli";
}
