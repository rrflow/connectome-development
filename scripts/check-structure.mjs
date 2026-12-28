import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { compare, findViolations } from "./structure.mjs";

/**
 * The structure gate. `structure.json` declares where source files go and
 * what may import what; `structure-baseline.json` lists what the tree broke
 * on the day the gate was turned on. A breakage not on that list fails. An
 * entry that no longer holds fails too, until `--shrink` takes it out, so the
 * list can only get shorter. `STRUCTURE.md` explains each rule.
 */

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const declaration = JSON.parse(readFileSync(join(root, "structure.json"), "utf8"));
const baselinePath = join(root, "structure-baseline.json");
const baseline = JSON.parse(readFileSync(baselinePath, "utf8"));

function read(directory, files) {
	for (const name of readdirSync(directory)) {
		const path = join(directory, name);
		if (statSync(path).isDirectory()) read(path, files);
		else if (/\.(ts|tsx)$/.test(name))
			files.set(relative(root, path).split(sep).join("/"), readFileSync(path, "utf8"));
	}
	return files;
}

const current = findViolations(declaration, read(join(root, declaration.root), new Map()));
const { added, fixed } = compare(baseline, current);

if (process.argv.includes("--shrink")) {
	if (added.length > 0) {
		console.error("The baseline only shrinks. These are new and are not added to it:");
		for (const violation of added) console.error(`  ${violation}`);
		process.exit(1);
	}
	const kept = current.filter((violation) => !added.includes(violation));
	writeFileSync(baselinePath, `${JSON.stringify(kept, null, "\t")}\n`);
	console.log(`Baseline: ${baseline.length} to ${kept.length} (${fixed.length} fixed).`);
	process.exit(0);
}

if (added.length > 0) {
	console.error(
		`Structure gate failed: ${added.length} new. Each line is rule | file | what is wrong; STRUCTURE.md says where the file belongs.`,
	);
	for (const violation of added) console.error(`  ${violation}`);
}
if (fixed.length > 0) {
	console.error(
		`Structure gate: ${fixed.length} recorded breakages no longer hold. Run \`node scripts/check-structure.mjs --shrink\` to take them off the baseline.`,
	);
	for (const violation of fixed) console.error(`  ${violation}`);
}
if (added.length > 0 || fixed.length > 0) process.exit(1);
console.log(`Structure holds: ${current.length} recorded breakages left to remove, none new.`);
