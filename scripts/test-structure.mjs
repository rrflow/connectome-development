/**
 * The structure gate's rules (scripts/structure.mjs) on small made-up trees:
 * what may import what, a feature never importing another, cross-cutting code
 * earning its place, names, index files, folder size, and a baseline that
 * only shrinks.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { compare, findViolations, identityOf } from "./structure.mjs";

const declaration = JSON.parse(readFileSync(new URL("../structure.json", import.meta.url), "utf8"));
const tree = (entries) => new Map(Object.entries(entries));
const rules = (violations) => violations.map((violation) => violation.split("|")[0]);
/** Two users from different boundaries, so a cross-cutting file under test has earned its place. */
const used = (path) => ({
	"src/features/query/Editor.tsx": `import "~/${path}";`,
	"src/shell/Frame.tsx": `import "~/${path}";`,
});

test("a tree that follows the declaration breaks nothing", () => {
	const files = tree({
		"src/routes/runtime/branches.tsx": 'import { Branches } from "~/features/branches";',
		"src/features/branches/index.ts": 'export { Branches } from "./Branches.page";',
		"src/features/branches/Branches.page.tsx":
			'import "./branches.queries"; import "./BranchRow";',
		"src/features/branches/branches.queries.ts": 'import "~/rrflow/session";',
		"src/features/branches/BranchRow.tsx":
			'import "./BranchRow.recipe"; import "~/shared/ui/Badge";',
		"src/features/branches/BranchRow.recipe.ts": "",
		"src/features/branches/useBranches.ts": "",
		"src/rrflow/session.ts": "",
		"src/shared/ui/Badge.tsx": "",
		...used("shared/ui/Badge"),
	});
	assert.deepEqual(findViolations(declaration, files), []);
});

test("imports run one way: nothing imports a layer above it", () => {
	const files = tree({
		"src/shared/ui/Panel.tsx": 'import "~/rrflow/session"; import "~/features/query/Editor";',
		"src/features/query/Editor.tsx": 'import "~/app/providers"; import "~/shared/ui/Panel";',
		"src/shell/Frame.tsx": 'import "~/features/query/Editor"; import "~/shared/ui/Panel";',
		"src/rrflow/session.ts": "",
		"src/app/providers.ts": "",
	});
	assert.deepEqual(findViolations(declaration, files), [
		"layer|src/features/query/Editor.tsx|features may not import app",
		"layer|src/shared/ui/Panel.tsx|shared may not import features",
		"layer|src/shared/ui/Panel.tsx|shared may not import rrflow",
		"layer|src/shell/Frame.tsx|shell may not import features",
	]);
});

test("a feature never imports another feature, not even its entry file", () => {
	const files = tree({
		"src/features/query/Editor.tsx":
			'import "~/features/access"; import "~/features/access/roles/RoleList"; import "./Results";',
		"src/features/query/Results.tsx": "",
		"src/features/access/index.ts": "",
		"src/features/access/roles/RoleList.tsx": "",
	});
	assert.deepEqual(findViolations(declaration, files), [
		"feature|src/features/query/Editor.tsx|imports features/access",
	]);
});

test("the cross-feature rule is the declaration's to set: through the entry file only", () => {
	const allowed = structuredClone(declaration);
	allowed.features.importAnotherFeature = "through-index";
	const files = tree({
		"src/features/query/Editor.tsx": 'import "~/features/access";',
		"src/features/query/Plan.tsx": 'import "~/features/access/roles/RoleList";',
		"src/features/access/index.ts": "",
		"src/features/access/roles/RoleList.tsx": "",
	});
	assert.deepEqual(findViolations(allowed, files), [
		"feature|src/features/query/Plan.tsx|imports features/access",
	]);
});

test("cross-cutting code needs two boundaries that use it", () => {
	const files = tree({
		"src/shared/ui/Badge.tsx": 'import "./badge-colors";',
		"src/shared/ui/badge-colors.ts": "",
		"src/shared/ui/Lonely.tsx": "",
		"src/shared/ui/Unused.tsx": "",
		"src/features/query/Editor.tsx": 'import "~/shared/ui/Badge"; import "~/shared/ui/Lonely";',
		"src/features/query/Results.tsx": 'import "~/shared/ui/Lonely";',
		"src/features/access/Roles.tsx": 'import "~/shared/ui/Badge";',
	});
	assert.deepEqual(findViolations(declaration, files), [
		"cross-cutting|src/shared/ui/Lonely.tsx|used by 1 of the 2 boundaries it needs (features/query)",
		"cross-cutting|src/shared/ui/Unused.tsx|used by 0 of the 2 boundaries it needs",
	]);
});

test("what cross-cutting code itself uses stays beside it, however few others use it", () => {
	const files = tree({
		"src/shared/ui/Modal.tsx": 'import "./ModalPreview";',
		"src/shared/ui/ModalPreview.tsx": "",
		"src/features/query/Editor.tsx":
			'import "~/shared/ui/Modal"; import "~/shared/ui/ModalPreview";',
		"src/features/access/Roles.tsx": 'import "~/shared/ui/Modal";',
	});
	assert.deepEqual(findViolations(declaration, files), []);
});

test("a name says what a file is", () => {
	const files = tree({
		"src/features/query/query-editor.tsx": "",
		"src/features/query/Editor.widget.tsx": "",
		"src/features/query/Editor.queries.ts": "",
		"src/features/query/editor.recipe.ts": "",
		"src/features/query/editor.helpers.ts": "",
		"src/features/query/editor.page.section.tsx": "",
		"src/features/query/Plan.section.tsx": "",
		"src/features/query/plan.schema.ts": "",
		"src/features/query/usePlan.ts": "",
		"src/features/query/usePlanMenu.tsx": "",
		"src/routes/runtime/$id/query/editor.tsx": "",
	});
	assert.deepEqual(findViolations(declaration, files), [
		"name|src/features/query/Editor.queries.ts|a module file is kebab-case, or a hook named useThing: Editor",
		"name|src/features/query/Editor.widget.tsx|.widget is not a component kind (page, section)",
		"name|src/features/query/editor.helpers.ts|.helpers is not a module kind (queries, schema, store)",
		"name|src/features/query/editor.page.section.tsx|has more than one kind suffix (.page.section)",
		"name|src/features/query/editor.recipe.ts|a .recipe file carries its component's name: editor",
		"name|src/features/query/query-editor.tsx|a component file is PascalCase: query-editor",
	]);
});

test("only a feature's entry is an index file, and a route's own index stays", () => {
	const files = tree({
		"src/features/query/index.ts": "",
		"src/features/query/results/index.ts": "",
		"src/shell/index.ts": "",
		"src/routes/runtime/$id/index.tsx": "",
	});
	assert.deepEqual(rules(findViolations(declaration, files)), ["index", "index"]);
});

test("a folder past its limit, a layer nobody declared and an exempt folder", () => {
	const many = Object.fromEntries(
		Array.from({ length: 13 }, (_, at) => [`src/features/query/part-${at}.ts`, ""]),
	);
	const found = findViolations(
		declaration,
		tree({ ...many, "src/helpers/thing.ts": "", "src/vendor/Anything_goes.tsx": "" }),
	);
	assert.deepEqual(found, [
		"folder-size|src/features/query|more than 12 source files",
		"unknown-layer|src/helpers/thing.ts|helpers is not a declared layer",
	]);
});

test("a baseline only shrinks: new breakage is added, repaired breakage is fixed", () => {
	const baseline = [
		"layer|src/a.ts|shared may not import rrflow",
		"cross-cutting|src/shared/B.tsx|used by 0 of the 2 boundaries it needs",
		"name|src/c.tsx|a component file is PascalCase: c",
	];
	const current = [
		"layer|src/a.ts|shared may not import rrflow",
		// A file already listed gains a second bad import: that is new.
		"layer|src/a.ts|shared may not import shell",
		// The same breakage with a different count is the same breakage.
		"cross-cutting|src/shared/B.tsx|used by 1 of the 2 boundaries it needs (shell)",
	];
	assert.deepEqual(compare(baseline, current), {
		added: ["layer|src/a.ts|shared may not import shell"],
		fixed: ["name|src/c.tsx|a component file is PascalCase: c"],
	});
	assert.equal(identityOf(baseline[1]), "cross-cutting|src/shared/B.tsx");
});
