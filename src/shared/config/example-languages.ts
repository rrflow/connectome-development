/**
 * The languages RRFlow ships a client for, in which the API reference and the
 * table guide show their examples. One list, read by the documentation views
 * and by the command palette's language commands.
 */
export type ExampleLanguage = "cli" | "js" | "py" | "go" | "java" | "csharp";

export const EXAMPLE_LANGUAGES: { value: ExampleLanguage; label: string; title: string }[] = [
	{ value: "cli", label: "CLI", title: "curl" },
	{ value: "js", label: "TypeScript", title: "TypeScript" },
	{ value: "py", label: "Python", title: "Python" },
	{ value: "go", label: "Go", title: "Go" },
	{ value: "java", label: "Java", title: "Java" },
	{ value: "csharp", label: ".NET", title: "C#" },
];

/** A saved documentation language RRFlow has no client for falls back to curl. */
export function exampleLanguage(saved: string | undefined): ExampleLanguage {
	return EXAMPLE_LANGUAGES.some((language) => language.value === saved)
		? (saved as ExampleLanguage)
		: "cli";
}
