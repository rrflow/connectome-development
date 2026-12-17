/**
 * Lays out a function's source. The formatter is loaded the first time it is
 * asked for; it is larger than the rest of the view.
 */
export async function formatSource(source: string): Promise<string> {
	const [{ format }, babel, estree] = await Promise.all([
		import("prettier/standalone"),
		import("prettier/plugins/babel"),
		import("prettier/plugins/estree"),
	]);
	const text = await format(source, {
		parser: "babel",
		plugins: [babel, estree],
		useTabs: false,
		printWidth: 90,
	});
	// A function is one expression. The formatter ends it as a statement.
	return text.trimEnd().replace(/;$/, "");
}
