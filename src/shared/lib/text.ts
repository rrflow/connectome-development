/** Letters as they are typed on any keyboard: "é" is "e" here. */
const withoutAccents = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/**
 * Whether the words of `query` appear in `text`, in that order, with anything
 * between them. Every character stands for itself; case does not matter.
 */
export function matchesWords(query: string, text: string): boolean {
	const within = text.toLowerCase();
	let from = 0;
	for (const word of query.toLowerCase().split(/\s+/).filter(Boolean)) {
		const at = within.indexOf(word, from);
		if (at < 0) return false;
		from = at + word.length;
	}
	return true;
}

/** Whether any of the searches in a comma-separated list matches `text`. */
export function matchesAny(queries: string, text: string): boolean {
	return queries.split(",").some((query) => query.trim() !== "" && matchesWords(query, text));
}

/** Whether a person typed the same words, whatever the case, spacing or accents. */
export function sameWords(a: string, b: string): boolean {
	const plain = (text: string) => withoutAccents(text).replace(/\s/g, "").toLowerCase();
	return plain(a) === plain(b);
}

/** A name as part of an address or a file name: "Été 2026" is "ete-2026". */
export function slugify(text: string): string {
	return withoutAccents(text)
		.toLowerCase()
		.replace(/\s+/g, "-")
		.replace(/[^\da-z-]/g, "")
		.split("-")
		.filter(Boolean)
		.join("-");
}

/** `name`, or `name 2`, `name 3` and so on when it is taken. */
export function uniqueName(name: string, taken: readonly string[]): string {
	if (!taken.includes(name)) return name;
	let number = 2;
	while (taken.includes(`${name} ${number}`)) number += 1;
	return `${name} ${number}`;
}

/** The word for `count` things. */
export function plural(count: number, one: string, many = `${one}s`): string {
	return count === 1 ? one : many;
}

/** Text written indented in the source, as it is meant to be read. */
export function dedent(text: string): string {
	const lines = text.split("\n");
	const indents = lines
		.filter((line) => line.trim() !== "")
		.map((line) => line.length - line.trimStart().length)
		.filter((indent) => indent > 0);
	const indent = indents.length > 0 ? Math.min(...indents) : 0;
	return lines
		.map((line) => (/^\s/.test(line) ? line.slice(indent) : line))
		.join("\n")
		.trim();
}
