/**
 * The structure rules, as pure functions over a map of files. The declaration
 * (`structure.json`) says what the rules are; nothing here names a folder.
 * `scripts/check-structure.mjs` runs them on the real tree.
 */
import { posix } from "node:path";

const SOURCE = /\.(ts|tsx)$/;
const IMPORT = /(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)["']([^"']+)["']/g;
const PASCAL = /^[A-Z][A-Za-z0-9]*$/;
const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The file a specifier names, as a path from the repository root, or null for a package. */
export function targetOf(root, file, specifier) {
	if (specifier.startsWith("~/")) return `${root}/${specifier.slice(2)}`;
	if (specifier.startsWith("."))
		return posix.normalize(posix.join(posix.dirname(file), specifier));
	return null;
}

/** Every import in `files` that stays inside the source root: `[from, to]` pairs. */
export function importsOf(root, files) {
	const edges = [];
	for (const [file, text] of files) {
		if (!SOURCE.test(file)) continue;
		for (const match of text.matchAll(IMPORT)) {
			const target = targetOf(root, file, match[1]);
			if (target?.startsWith(`${root}/`)) edges.push([file, target]);
		}
	}
	return edges;
}

const parts = (root, path) => path.slice(root.length + 1).split("/");

/** The layer a path belongs to: its first folder under the source root. */
export const layerOf = (root, path) => parts(root, path)[0];

/**
 * The boundary a path belongs to: its layer, or inside the features folder
 * the feature itself. Two files of one boundary are the same user of a module.
 */
export function boundaryOf(declaration, path) {
	const [layer, second] = parts(declaration.root, path);
	return layer === declaration.features.folder && second ? `${layer}/${second}` : layer;
}

const withoutExtension = (path) => path.replace(/\.(tsx?|jsx?|s?css)$/, "");

/** What a file's name must look like, from the declaration's kinds. */
function nameProblem(declaration, file) {
	const { naming } = declaration;
	const name = posix.basename(file);
	const isComponentFile = name.endsWith(".tsx");
	const stem = name.replace(/\.tsx?$/, "");
	const [base, ...kinds] = stem.split(".");
	if (kinds.length > 1) return `has more than one kind suffix (.${kinds.join(".")})`;
	const kind = kinds[0];
	if (isComponentFile) {
		if (kind && !naming.componentKinds.includes(kind))
			return `.${kind} is not a component kind (${naming.componentKinds.join(", ")})`;
		// A hook that draws something is still a hook, and keeps a hook's name.
		const drawingHook = new RegExp(`^${naming.hookPrefix}[A-Z][A-Za-z0-9]*$`);
		if (!kind && drawingHook.test(base)) return null;
		return PASCAL.test(base) ? null : `a component file is ${naming.component}: ${base}`;
	}
	if (stem === "index") return null;
	if (kind && naming.besideComponent.includes(kind))
		return PASCAL.test(base) ? null : `a .${kind} file carries its component's name: ${base}`;
	if (kind && !naming.moduleKinds.includes(kind))
		return `.${kind} is not a module kind (${naming.moduleKinds.join(", ")})`;
	const hook = new RegExp(`^${naming.hookPrefix}[A-Z][A-Za-z0-9]*$`);
	return KEBAB.test(base) || hook.test(base)
		? null
		: `a module file is kebab-case, or a hook named ${naming.hookPrefix}Thing: ${base}`;
}

/**
 * Every place `files` breaks the declaration, as `rule|path|detail` strings,
 * sorted. The same breakage always produces the same string, so a baseline of
 * them can be compared exactly.
 */
export function findViolations(declaration, files) {
	const { root, layers, features, crossCutting, limits, exempt } = declaration;
	const found = new Set();
	const exemptFolder = (path) => exempt.folders.includes(layerOf(root, path));
	const sources = [...files.keys()].filter(
		(file) => SOURCE.test(file) && file.startsWith(`${root}/`) && !exemptFolder(file),
	);

	for (const file of sources) {
		const layer = layerOf(root, file);
		if (!(layer in layers)) found.add(`unknown-layer|${file}|${layer} is not a declared layer`);
	}

	const users = new Map();
	for (const [from, to] of importsOf(root, files)) {
		if (exemptFolder(from) || exemptFolder(to)) continue;
		const [fromLayer, toLayer] = [layerOf(root, from), layerOf(root, to)];
		if (fromLayer !== toLayer && layers[fromLayer] && !layers[fromLayer].includes(toLayer)) {
			found.add(`layer|${from}|${fromLayer} may not import ${toLayer}`);
		}
		if (fromLayer === features.folder && toLayer === features.folder) {
			const [mine, theirs] = [boundaryOf(declaration, from), boundaryOf(declaration, to)];
			if (mine !== theirs) {
				// A feature's entry is reached by its folder's name or by the file itself.
				const reached = withoutExtension(to);
				const throughEntry =
					reached === `${root}/${theirs}` || reached === `${root}/${theirs}/index`;
				if (features.importAnotherFeature !== "through-index" || !throughEntry) {
					found.add(`feature|${from}|imports ${theirs}`);
				}
			}
		}
		if (crossCutting.folders.includes(toLayer)) {
			const key = withoutExtension(to);
			if (!users.has(key)) users.set(key, new Set());
			users.get(key).add(boundaryOf(declaration, from));
		}
	}

	// Cross-cutting code earns its place by having enough users outside itself.
	// What other cross-cutting code uses is that code's support: it can live
	// nowhere higher, and it goes when the file that needs it goes.
	for (const file of sources) {
		if (!crossCutting.folders.includes(layerOf(root, file))) continue;
		const by = users.get(withoutExtension(file)) ?? new Set();
		const outside = [...by].filter((boundary) => !crossCutting.folders.includes(boundary));
		if (crossCutting.folders.some((folder) => by.has(folder))) continue;
		if (outside.length < crossCutting.minimumBoundaries) {
			found.add(
				`cross-cutting|${file}|used by ${outside.length} of the ${crossCutting.minimumBoundaries} boundaries it needs${outside.length ? ` (${outside.sort().join(", ")})` : ""}`,
			);
		}
	}

	const counts = new Map();
	for (const file of sources) {
		const folder = posix.dirname(file);
		counts.set(folder, (counts.get(folder) ?? 0) + 1);

		const name = posix.basename(file);
		const [layer, second, ...rest] = parts(root, file);
		if (/^index\.tsx?$/.test(name) && !exempt.namingFolders.includes(layer)) {
			const isEntry =
				layer === features.folder && rest.length === 1 && name === features.entry && second;
			if (!isEntry)
				found.add(`index|${file}|only a feature's ${features.entry} is an index file`);
			continue;
		}
		if (
			exempt.namingFolders.includes(layer) ||
			exempt.files.includes(file.slice(root.length + 1))
		)
			continue;
		const problem = nameProblem(declaration, file);
		if (problem) found.add(`name|${file}|${problem}`);
	}
	for (const [folder, count] of counts) {
		if (count > limits.sourceFilesPerFolder) {
			found.add(
				`folder-size|${folder}|more than ${limits.sourceFilesPerFolder} source files`,
			);
		}
	}
	return [...found].sort();
}

/** Rules whose detail carries a count, which changes while the breakage stays the same one. */
const COUNTED = new Set(["cross-cutting", "folder-size"]);

/**
 * What makes two reports the same breakage. For most rules that is the whole
 * line, so a file already on the baseline cannot gain a second bad import
 * unnoticed; a counted rule is known by its rule and path.
 */
export const identityOf = (violation) =>
	COUNTED.has(violation.split("|")[0]) ? violation.split("|").slice(0, 2).join("|") : violation;

/**
 * What a run means against the recorded baseline: `added` are new breakages,
 * which fail; `fixed` are baseline entries that no longer hold, which must be
 * taken out so the list only ever shrinks.
 */
export function compare(baseline, current) {
	const known = new Set(baseline.map(identityOf));
	const now = new Set(current.map(identityOf));
	return {
		added: current.filter((violation) => !known.has(identityOf(violation))),
		fixed: baseline.filter((violation) => !now.has(identityOf(violation))),
	};
}
