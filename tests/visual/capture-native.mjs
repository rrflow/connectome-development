import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import process from "node:process";
import { chromium } from "@playwright/test";

/**
 * Captures the RRFlow-native desktop screens (sprint 009, decision 17): the
 * project engines dialog, the exact installation preview, serving, and every
 * runtime workbench lens on a seeded engram.
 *
 *   node tests/visual/capture-native.mjs --root <worktree> --exe <connectome.exe> \
 *     --engine-dir <dir holding rrflow.exe> --out <dir> [--theme dark|light] [--port 9333] \
 *     [--window 1440x1800]
 *
 * The default window is tall enough that each lens fits in one image. Pass a
 * real window size, such as 1440x900 or 1366x768, to capture what a person sees
 * without scrolling: sprint 016 judges every screen at a real window size.
 *
 * Build the desktop with `VITE_CONNECTOME_PREVIEW=true pnpm tauri build --debug
 * --no-bundle`: a preview build keeps its data in `RRFlow/ConnectomePreview`,
 * apart from the user's own Connectome data. The webview profile goes to a
 * scratch folder through `WEBVIEW2_USER_DATA_FOLDER`, and Playwright attaches
 * through WebView2's remote debugging port. After serving, the engram is
 * seeded with the lens fixture by the native test
 * `seed_served_engram_for_visual_capture`, which reads the operator credential
 * inside the native process; the capture only passes its path.
 */

const args = Object.fromEntries(
	process.argv.slice(2).reduce((pairs, value, index, all) => {
		if (value.startsWith("--")) {
			pairs.push([value.slice(2), all[index + 1]]);
		}
		return pairs;
	}, []),
);
const root = resolve(args.root ?? ".");
const exe = resolve(args.exe);
const engineDir = resolve(args["engine-dir"]);
const out = resolve(args.out ?? "visual-native");
const port = Number(args.port ?? 9333);
const theme = args.theme ?? "dark";
const [windowWidth, windowHeight] = (args.window ?? "1440x1800").split("x").map(Number);
mkdirSync(out, { recursive: true });

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const log = { captured: [], failed: [], steps: [] };
const answers = async () => {
	try {
		return (await fetch(`http://127.0.0.1:${port}/json/version`)).ok;
	} catch {
		return false;
	}
};
// Something already answering on the port is an earlier run's webview; the
// capture would attach to it instead of the application it starts.
if (await answers()) {
	throw new Error(`port ${port} is already in use; stop the earlier Connectome first`);
}
const app = spawn(exe, [], {
	env: {
		...process.env,
		PATH: `${engineDir}${process.platform === "win32" ? ";" : ":"}${process.env.PATH}`,
		WEBVIEW2_USER_DATA_FOLDER: join(out, "webview2"),
		WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}`,
	},
	stdio: "ignore",
});
const stopApp = () => {
	if (process.platform === "win32") {
		spawnSync("taskkill", ["/pid", String(app.pid), "/T", "/F"], { stdio: "ignore" });
	} else {
		app.kill("SIGTERM");
	}
};

let page;
const slug = (s) => s.toLowerCase().replace(/\W+/g, "-").replace(/^-|-$/g, "");
const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Text that differs on every run: the engram's instance, project and engram
// identities (each installation draws a new identity), its loopback port,
// clock dates and times, the clock reading a query is pinned to, measured
// durations and the capture's own folder.
const VARIABLE_TEXT = [
	/(instance|project|engram)-[0-9a-f]{6,}/,
	/127\.0\.0\.1:\d+/,
	/\d{1,2}\/\d{1,2}\/\d{4}/,
	/\d{1,2}:\d{2}(:\d{2})?\s?[AP]M/,
	/(?<=AT VALID )\d+/,
	/\b\d+(\.\d+)?\s?(ms|µs|s)\b/,
	new RegExp(literal(out)),
].map((pattern) => pattern.source);
// Paints magenta, which the compare ignores, over exactly the characters that
// match, in text, in code editor lines and inside text fields, so the words
// around them stay in the image. A match scrolled out of its container is
// clipped to what shows.
const paintMasks = () =>
	page.evaluate((sources) => {
		const patterns = sources.map((source) => new RegExp(source, "g"));
		const matches = (text) =>
			patterns.flatMap((pattern) =>
				[...text.matchAll(pattern)].map((match) => [
					match.index,
					match.index + match[0].length,
				]),
			);
		const boxes = [];
		const add = (rects, element) => {
			for (const rect of rects) {
				let { left, top, right, bottom } = rect;
				for (let at = element; at && at !== document.body; at = at.parentElement) {
					const style = getComputedStyle(at);
					if (/hidden|auto|scroll|clip/.test(`${style.overflowX} ${style.overflowY}`)) {
						const clip = at.getBoundingClientRect();
						left = Math.max(left, clip.left);
						top = Math.max(top, clip.top);
						right = Math.min(right, clip.right);
						bottom = Math.min(bottom, clip.bottom);
					}
				}
				if (right > left && bottom > top) {
					boxes.push({ left, top, right, bottom });
				}
			}
		};
		const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
		for (let node = walker.nextNode(); node; node = walker.nextNode()) {
			if (node.parentElement?.closest(".cm-line")) {
				continue;
			}
			for (const [start, end] of matches(node.nodeValue)) {
				const range = document.createRange();
				range.setStart(node, start);
				range.setEnd(node, end);
				add(range.getClientRects(), node.parentElement);
			}
		}
		// A code editor splits a line into one text node per token, so a match
		// is found in the whole line and painted across the nodes it spans.
		for (const line of document.querySelectorAll(".cm-line")) {
			const nodes = [];
			let text = "";
			const inLine = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
			for (let node = inLine.nextNode(); node; node = inLine.nextNode()) {
				nodes.push({ node, from: text.length });
				text += node.nodeValue;
			}
			const at = (offset, end) => {
				const found = nodes.findLast(({ from }) => (end ? from < offset : from <= offset));
				return [found.node, offset - found.from];
			};
			for (const [start, end] of matches(text)) {
				const range = document.createRange();
				range.setStart(...at(start, false));
				range.setEnd(...at(end, true));
				add(range.getClientRects(), line);
			}
		}
		// A field's value has no text node, so a hidden copy laid out like the
		// field locates the matching characters.
		for (const field of document.querySelectorAll("textarea, input")) {
			const value = field.value ?? "";
			const found = matches(value);
			if (found.length === 0) {
				continue;
			}
			const style = getComputedStyle(field);
			const frame = field.getBoundingClientRect();
			const copy = document.createElement("div");
			for (const property of [
				"fontFamily",
				"fontSize",
				"fontWeight",
				"fontStyle",
				"letterSpacing",
				"wordSpacing",
				"lineHeight",
				"paddingTop",
				"paddingRight",
				"paddingBottom",
				"paddingLeft",
				"borderTopWidth",
				"borderRightWidth",
				"borderBottomWidth",
				"borderLeftWidth",
				"boxSizing",
				"textIndent",
				"tabSize",
			]) {
				copy.style[property] = style[property];
			}
			Object.assign(copy.style, {
				position: "fixed",
				left: `${frame.left}px`,
				top: `${frame.top}px`,
				width: `${frame.width}px`,
				borderStyle: "solid",
				borderColor: "transparent",
				visibility: "hidden",
				whiteSpace: field.tagName === "TEXTAREA" ? "pre-wrap" : "pre",
				overflowWrap: "break-word",
			});
			document.body.append(copy);
			for (const [start, end] of found) {
				const mark = document.createElement("span");
				mark.textContent = value.slice(start, end);
				copy.replaceChildren(value.slice(0, start), mark, value.slice(end));
				add(mark.getClientRects(), field);
			}
			copy.remove();
		}
		for (const box of boxes) {
			const paint = document.createElement("div");
			paint.className = "visual-capture-mask";
			Object.assign(paint.style, {
				position: "fixed",
				left: `${box.left}px`,
				top: `${box.top}px`,
				width: `${box.right - box.left}px`,
				height: `${box.bottom - box.top}px`,
				background: "#ff00ff",
				zIndex: "2147483647",
				pointerEvents: "none",
			});
			document.body.append(paint);
		}
		return boxes.length;
	}, VARIABLE_TEXT);
const shot = async (name) => {
	await page.mouse.move(windowWidth - 1, windowHeight - 1);
	await wait(800);
	log.masks = { ...(log.masks ?? {}), [name]: await paintMasks() };
	try {
		// The project folder input scrolls its value, so it is masked whole.
		await page.screenshot({
			path: join(out, `native-${name}.png`),
			mask: [page.getByLabel("Project directory")],
			maskColor: "#ff00ff",
		});
	} finally {
		await page.evaluate(() => {
			for (const paint of document.querySelectorAll(".visual-capture-mask")) {
				paint.remove();
			}
		});
	}
	log.captured.push(name);
};
const note = async (name) => {
	const buttons = await page.evaluate(() =>
		[...document.querySelectorAll("button")]
			.map((b) => (b.getAttribute("aria-label") || b.textContent || "").trim())
			.filter(Boolean),
	);
	log.steps.push({ name, url: page.url(), buttons: buttons.slice(-40) });
};
// `--only <group>` runs the setup steps and then only the steps whose names
// start with the group, such as `--only query` for the Query view's states.
const SETUP = new Set([
	"set-light-theme",
	"overview",
	"project-engines",
	"installation-preview",
	"install-and-serve",
	"seed",
	"workbench",
]);
const step = async (name, fn) => {
	// The lens steps find each view's address, which the later groups open.
	const setup = SETUP.has(name) || name.startsWith("lens ");
	if (args.only && !setup && !name.startsWith(args.only)) return;
	try {
		await fn();
		await note(name);
	} catch (e) {
		log.failed.push(`${name}: ${String(e.message).split("\n")[0].slice(0, 200)}`);
		await note(`${name} (failed)`).catch(() => {});
		// A dialog a failed step left open would block every later step.
		await page?.keyboard.press("Escape").catch(() => {});
		await page?.keyboard.press("Escape").catch(() => {});
	}
};
const invoke = (command, payload) =>
	page.evaluate(([c, p]) => window.__TAURI_INTERNALS__.invoke(c, p), [command, payload ?? {}]);
// The served engrams, from either status shape: a list of served engrams
// before step F4a, then every tracked instance with its lifecycle.
const servedEngrams = async () => {
	const status = await invoke("rrd_engram_status", { request: { projects: [], executable: "" } });
	return Array.isArray(status)
		? status
		: (status?.instances ?? [])
				.filter((instance) => instance.state === "ready")
				.map((instance) => instance.engram);
};

try {
	let ready = false;
	for (let i = 0; i < 240 && !ready; i++) {
		ready = await answers();
		if (!ready) {
			await wait(500);
		}
	}
	if (!ready) {
		throw new Error("the webview debugging port never opened");
	}
	const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
	const context = browser.contexts()[0];
	for (let i = 0; i < 40 && !page; i++) {
		page = context.pages()[0];
		await wait(250);
	}
	await page.setViewportSize({ width: windowWidth, height: windowHeight });
	// Times render in UTC, so a masked time is the same width on any machine.
	const cdp = await context.newCDPSession(page);
	await cdp.send("Emulation.setTimezoneOverride", { timezoneId: "UTC" });
	// The first launch after a build can paint late, so the overview's own
	// content, not the fixed wait alone, says the window is ready.
	await page
		.getByRole("button", { name: "Start local RRFlow" })
		.first()
		.waitFor({ timeout: 60_000 });
	await wait(4000);
	if (theme === "light") {
		await step("set-light-theme", async () => {
			await page.getByRole("button", { name: "Settings", exact: true }).first().click();
			await wait(1200);
			const index = await page
				.locator("input")
				.evaluateAll((els) => els.findIndex((e) => e.value === "Dark"));
			if (index < 0) throw new Error("theme input not found");
			// Centred, so the preferences' sticky search bar does not cover it.
			await page
				.locator("input")
				.nth(index)
				.evaluate((input) => input.scrollIntoView({ block: "center" }));
			await wait(600);
			await page.locator("input").nth(index).click();
			await wait(600);
			await page.getByRole("option", { name: "Light", exact: true }).first().click();
			await wait(800);
			await page.keyboard.press("Escape");
			await wait(800);
		});
	}

	await step("overview", () => shot("overview"));
	await step("project-engines", async () => {
		await page.getByRole("button", { name: "Start local RRFlow" }).first().click();
		await wait(2000);
		await shot("project-engines");
	});
	await step("installation-preview", async () => {
		// A fresh project folder under the capture's output, so every run
		// installs and seeds its own engram.
		await page.getByLabel("Project directory").first().fill(join(out, "project"));
		await page.getByRole("button", { name: "Add project", exact: true }).first().click();
		await wait(8000);
		await shot("installation-preview");
	});
	await step("install-and-serve", async () => {
		await page.getByRole("button", { name: "Install and open RRFlow" }).first().click();
		await wait(3000);
		await shot("serving-stages");
		for (let i = 0; i < 90; i++) {
			const served = await servedEngrams();
			if (Array.isArray(served) && served.length > 0) {
				log.served = served.map((s) => ({
					endpoint: s.endpoint,
					instance: s.instance,
					project: s.project,
				}));
				break;
			}
			await wait(1000);
		}
		await wait(4000);
		await shot("served");
	});
	await step("seed", async () => {
		const [served] = await servedEngrams();
		const seed = spawnSync(
			"cargo",
			[
				"test",
				"--manifest-path",
				join(root, "src-tauri", "Cargo.toml"),
				"--locked",
				"seed_served_engram_for_visual_capture",
				"--",
				"--ignored",
			],
			{
				env: {
					...process.env,
					CONNECTOME_CAPTURE_ENDPOINT: served.endpoint,
					CONNECTOME_CAPTURE_INSTANCE: served.instance,
					CONNECTOME_CAPTURE_CREDENTIAL: served.credential_path,
				},
				encoding: "utf8",
			},
		);
		log.seed = {
			status: seed.status,
			tail: `${seed.stdout ?? ""}`.split("\n").slice(-6).join("\n"),
		};
		if (seed.status !== 0) {
			throw new Error(`seeding failed: ${seed.stderr?.split("\n").slice(-4).join(" ")}`);
		}
	});
	await step("workbench", async () => {
		// Serving a project opens its address; a stray click must not move this start point.
		await page.goto(page.url().replace(/(\/runtime\/[^/]+).*/, "$1"), {
			waitUntil: "domcontentloaded",
		});
		await wait(6000);
		await shot("workbench-overview");
	});
	const workbench = page.url();
	const back = async () => {
		await page.goto(workbench, { waitUntil: "domcontentloaded" });
		await wait(4000);
	};
	// A view is a tab of its area: the sidebar opens the area, its tabs the view.
	const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	const open = async (area, tab) => {
		await page
			.getByRole("navigation", { name: "Project areas" })
			.getByRole("button", { name: area, exact: true })
			.click();
		// A tab's name is its label, then its live count when the engine reported one.
		await page.getByRole("tab", { name: new RegExp(`^${literal(tab)}(\\s*\\d+)?$`) }).click();
		// The tab's hint would cover the page it opened.
		await page.mouse.move(windowWidth - 4, windowHeight - 4);
	};
	// The Query view (Query > Query) in the states the inherited view was
	// captured in (tests/visual/baseline/inherited/38142b7), over the seeded engram.
	const queryView = async () => {
		await page.goto(`${workbench.replace(/\/$/, "")}/query/editor`, {
			waitUntil: "domcontentloaded",
		});
		await wait(5000);
	};
	const queryTab = async (name) => {
		await page.locator("#tabs").getByText(name, { exact: true }).click();
		await wait(1200);
	};
	const runScript = async () => {
		await page.getByRole("button", { name: "Run query", exact: true }).first().click();
		await wait(4000);
	};
	const resultMode = async (mode) => {
		await page.getByRole("button", { name: "Change result mode", exact: true }).click();
		await wait(400);
		await page.getByRole("menuitem", { name: new RegExp(`^${mode}`) }).click();
		await wait(2500);
	};
	await step("query-starters", async () => {
		await queryView();
		for (const [name, state] of [
			["rrflowQL basics", "rrflowql-basics"],
			["Graph queries", "graph-queries"],
			["Search queries", "search-queries"],
		]) {
			await queryTab(name);
			await shot(`query-starter-${state}`);
		}
	});
	await step("query-results", async () => {
		await queryView();
		await queryTab("rrflowQL basics");
		await runScript();
		await shot("query-seed-combined");
		await page.getByRole("button", { name: "Change result mode", exact: true }).click();
		await wait(600);
		await shot("query-result-mode-menu");
		await page.keyboard.press("Escape");
		for (const [mode, state] of [
			["Individual", "individual"],
			["Table", "table"],
			["Plan", "plan"],
			["Combined", "combined"],
		]) {
			await resultMode(mode);
			await shot(`query-result-${state}`);
		}
	});
	await step("query-graph", async () => {
		await queryView();
		await queryTab("Graph queries");
		await runScript();
		await shot("query-graph-traversal");
		await resultMode("Graph");
		await wait(3000);
		await shot("query-result-graph");
		await resultMode("Combined");
	});
	await step("query-live", async () => {
		await queryView();
		await queryTab("rrflowQL basics");
		await resultMode("Live");
		await runScript();
		await shot("query-result-live");
		const stop = page.getByRole("button", { name: "Stop listening" });
		if (await stop.isVisible()) await stop.click();
		await resultMode("Combined");
	});
	await step("query-variables", async () => {
		await queryView();
		await queryTab("rrflowQL basics");
		await page.getByRole("button", { name: "Show variables", exact: true }).click();
		await wait(1500);
		await shot("query-variables");
		await page.getByRole("button", { name: "Hide variables", exact: true }).click();
	});
	await step("query-saved-history", async () => {
		await queryView();
		await queryTab("rrflowQL basics");
		await page.getByRole("button", { name: "Save query", exact: true }).click();
		await wait(800);
		await page.getByRole("textbox", { name: "Name", exact: true }).fill("Every document");
		await page.getByRole("button", { name: "Save", exact: true }).click();
		await wait(800);
		await page.getByText("Saved queries", { exact: true }).click();
		await wait(1500);
		await shot("query-saved");
		await page.keyboard.press("Escape");
		await wait(600);
		await page.getByText("Query history", { exact: true }).click();
		await wait(1500);
		await shot("query-history");
		await page.keyboard.press("Escape");
	});
	// The Explorer (Knowledge > Tables) in the states the inherited Explorer,
	// record inspector, record creator and geography drawer were captured in
	// (tests/visual/baseline/inherited/38142b7), over the seeded engram. Writes
	// stop at the engine's preview and are discarded, so the engram is unchanged.
	const explorerView = async () => {
		await page.goto(`${workbench.replace(/\/$/, "")}/knowledge/tables`, {
			waitUntil: "domcontentloaded",
		});
		await wait(4000);
	};
	const chooseTable = async (table) => {
		await page.getByText(table, { exact: true }).first().click();
		await wait(2500);
	};
	const detailsColumn = () => page.getByRole("complementary", { name: "Details" });
	await step("explorer-tables", async () => {
		await explorerView();
		await shot("explorer");
		await chooseTable("document");
		await shot("explorer-table");
		await chooseTable("links_to");
		await shot("explorer-relation-table");
	});
	await step("explorer-inspector", async () => {
		await explorerView();
		await chooseTable("document");
		await page.getByRole("row").nth(1).click();
		await wait(2500);
		await shot("inspector-open");
		await detailsColumn().getByText("Details", { exact: true }).click();
		await wait(800);
		await shot("inspector-details");
		await detailsColumn().evaluate((aside) => {
			aside.scrollTop = aside.scrollHeight;
		});
		await wait(800);
		await shot("inspector-relations");
		await detailsColumn().getByRole("button", { name: "Edit record" }).click();
		await wait(2500);
		await shot("inspector-content");
		await page.keyboard.press("Escape");
		await wait(600);
	});
	await step("explorer-creator", async () => {
		await explorerView();
		await chooseTable("document");
		await page.getByRole("button", { name: "Create record" }).first().click();
		await wait(1500);
		await shot("explorer-record-creator");
		await page
			.locator(".mantine-Drawer-body")
			.getByLabel("Id", { exact: true })
			.fill("capture-note");
		await page.locator(".mantine-Drawer-body .cm-content").first().click();
		await page.keyboard.press("ControlOrMeta+a");
		await page.keyboard.insertText('{ "title": "Capture note", "group": "one" }');
		await page.getByRole("button", { name: "Preview record", exact: true }).click();
		await wait(3000);
		await shot("explorer-record-preview");
		await page.keyboard.press("Escape");
		await wait(600);
	});
	await step("explorer-geography", async () => {
		await explorerView();
		await chooseTable("location");
		await shot("explorer-geo-table");
		await page
			.getByText(/° \d\d' [\d.]+" [NS], /)
			.first()
			.click();
		await wait(3000);
		await shot("geography-drawer");
		await page.keyboard.press("Escape");
		await wait(600);
	});
	await step("explorer-retire", async () => {
		await explorerView();
		await chooseTable("document");
		await page.getByRole("row").nth(1).click({ button: "right" });
		await wait(800);
		await shot("explorer-row-menu");
		await page.getByText("Retire record", { exact: true }).click();
		await wait(3000);
		await shot("explorer-retire-preview");
		await page.getByRole("button", { name: "Discard", exact: true }).click();
		await wait(600);
	});
	for (const [name, area, tab] of [
		["knowledge", "Knowledge", "Graph"],
		["tasks", "Reasoning", "Tasks"],
		["api-reference", "System", "API reference"],
	]) {
		await step(`tab ${name}`, async () => {
			await back();
			await open(area, tab);
			await wait(3000);
			await shot(`workbench-${name}`);
		});
	}
	// Every view of every area, opened and captured against the served engram.
	await step("every view", async () => {
		await back();
		const names = async (locator) =>
			(await locator.allInnerTexts())
				.map((text) => text.replace(/\s*\d+\s*$/, "").trim())
				.filter(Boolean);
		// The first two entries open the Projects window and a view of Reasoning.
		const areas = (
			await names(page.getByRole("navigation", { name: "Project areas" }).getByRole("button"))
		).filter((name) => name !== "Projects" && name !== "Workbench");
		log.views = {};
		for (const area of areas) {
			await page
				.getByRole("navigation", { name: "Project areas" })
				.getByRole("button", { name: area, exact: true })
				.click();
			await wait(1000);
			for (const tab of await names(page.getByRole("tablist").first().getByRole("tab"))) {
				await open(area, tab);
				await wait(4000);
				await shot(`view-${slug(area)}-${slug(tab)}`);
				log.views[`${area} / ${tab}`] = page.url();
			}
		}
	});
	await step("functions-states", async () => {
		// By its address: the view is a tab of the Query area, not a menu entry.
		await page.goto(`${workbench.replace(/\/$/, "")}/query/functions`, {
			waitUntil: "domcontentloaded",
		});
		await wait(6000);
		await shot("functions-empty");
		// Write a function, which the engine stores as its next catalogue revision.
		const replace = async (testId, text) => {
			await page.getByTestId(testId).locator(".cm-content").click();
			await page.keyboard.press("ControlOrMeta+A");
			await page.keyboard.insertText(text);
			await wait(400);
		};
		await page.getByRole("button", { name: "New function" }).click();
		await wait(600);
		await page.getByRole("textbox", { name: "Name" }).fill("double");
		await page.getByRole("button", { name: "Create", exact: true }).click();
		await wait(800);
		await replace("function-source", "(input) => ({ doubled: input.n * 2 })");
		await shot("functions-draft");
		await page.getByRole("button", { name: "Save function" }).click();
		await wait(4000);
		if ((await page.getByTestId("function-count").innerText()).trim() !== "1")
			throw new Error("the engine did not store the function");
		// Run it in the engine and read its answer.
		await replace("function-input", '{"n": 21}');
		await page.getByRole("button", { name: "Run", exact: true }).click();
		await wait(4000);
		const output = await page.getByTestId("function-output").innerText();
		if (!output.includes("42")) throw new Error(`the function did not answer 42: ${output}`);
		await page.getByTestId("function-output").scrollIntoViewIfNeeded();
		await wait(600);
		await shot("functions-run");
		await page.mouse.wheel(0, -4000);
		await wait(600);
		await shot("functions-saved");
	});
	await step("api-reference-states", async () => {
		// By its address: the view is a tab of the System area, not a menu entry.
		await page.goto(`${workbench.replace(/\/$/, "")}/system/api`, {
			waitUntil: "domcontentloaded",
		});
		await wait(6000);
		// The guide to one of the project's own tables sits above the reference.
		const guide = page.locator("[data-guide]");
		if ((await guide.count()) === 0)
			throw new Error("the Documentation view shows no guide for the project's tables");
		await shot("documentation-guide");
		await guide.last().scrollIntoViewIfNeeded();
		await wait(800);
		await shot("documentation-guide-write");
		// The topic list jumps to an operation and follows the article in view.
		const topics = page.getByRole("navigation", { name: "API topics" });
		const active = () => topics.locator('[aria-current="true"]').innerText();
		const expect = async (what, wanted) => {
			const shown = await active();
			if (shown !== wanted)
				throw new Error(`${what}: the topic list shows "${shown}", not "${wanted}"`);
		};
		const query = "Run a bounded rrflowQL query at one read stamp";
		await topics.getByText(query, { exact: true }).click();
		await wait(2500);
		await expect("after a jump", query);
		await shot("api-reference-query");
		// Opening the language list scrolls back to the top, where the first
		// operation is the one in view.
		await page.locator('input[aria-label="Example language"]').last().click();
		await wait(600);
		await page.getByRole("option", { name: "Python", exact: true }).click();
		await wait(1500);
		const first = await topics.locator("[data-topic]").first().innerText();
		await expect("at the top", first);
		await shot("api-reference-python");
		// Leave the saved language as it was for later runs.
		await page.locator('input[aria-label="Example language"]').last().click();
		await wait(600);
		await page.getByRole("option", { name: "CLI", exact: true }).click();
		await wait(800);
		// Scrolling by hand moves the active topic to an article in view.
		await page.mouse.move(windowWidth * 0.7, windowHeight * 0.7);
		await page.mouse.wheel(0, 4000);
		await wait(1500);
		// Both the article and its topic are in view.
		const inView = await topics.locator('[aria-current="true"]').evaluate((topic) => {
			const article = document.getElementById(`api-${topic.getAttribute("data-topic")}`);
			const list = topic.closest("nav");
			if (!article || !list) return false;
			const page = article.getBoundingClientRect();
			const bounds = list.getBoundingClientRect();
			const item = topic.getBoundingClientRect();
			return (
				page.bottom > 0 &&
				page.top < window.innerHeight &&
				item.top >= bounds.top &&
				item.bottom <= bounds.bottom
			);
		});
		const scrolledTo = await active();
		if (scrolledTo === first || !inView) {
			throw new Error(
				`after scrolling, the topic list shows "${scrolledTo}", and it or its article is out of view`,
			);
		}
		log.apiReferenceScrolledTo = scrolledTo;
	});
	for (const [card, area, tab] of [
		["Data models", "Knowledge", "Schema"],
		["Records & relations", "Knowledge", "Graph"],
		["Vectors", "Knowledge", "Vectors"],
		["Storage engine", "Engine", "Storage"],
	]) {
		await step(`lens ${card}`, async () => {
			await back();
			await open(area, tab);
			await wait(4000);
			await shot(`lens-${slug(card)}`);
			log.lensUrls = { ...(log.lensUrls ?? {}), [card]: page.url() };
		});
	}
	await step("records-graph-states", async () => {
		await page.goto(log.lensUrls["Records & relations"], { waitUntil: "domcontentloaded" });
		await wait(5000);
		const find = page.getByLabel("Find a record").first();
		await find.click();
		await find.fill("a1");
		await wait(800);
		await page.getByRole("option").first().click();
		await wait(3000);
		await shot("records-selected");
		// One object at three depths, with its links in view at each.
		for (const depth of ["Details", "Raw", "Plain words"]) {
			await page
				.getByRole("complementary", { name: "Details" })
				.getByText(depth, { exact: true })
				.click();
			await wait(600);
			if (
				!(await page
					.getByText(/^Links to/)
					.first()
					.isVisible())
			) {
				throw new Error(`the inspector lost its links at depth ${depth}`);
			}
			if (depth !== "Plain words") await shot(`inspector-${slug(depth)}`);
		}
		await page.getByRole("button", { name: "Close details" }).first().click();
		await wait(800);
		await shot("inspector-closed");
		await page.getByRole("button", { name: "Show details" }).first().click();
		await wait(800);
		await page.getByText("Around the selection", { exact: true }).first().click();
		await wait(3000);
		await shot("records-around-selection");
		// The selected record's label is on the hover layer, so this counts the others'.
		const labelled = await page
			.locator("canvas.sigma-labels")
			.first()
			.evaluate((canvas) => {
				const { width, height } = canvas;
				const pixels = canvas.getContext("2d").getImageData(0, 0, width, height).data;
				let painted = 0;
				for (let alpha = 3; alpha < pixels.length; alpha += 4) {
					if (pixels[alpha] > 0) painted += 1;
				}
				return painted;
			});
		if (labelled === 0) {
			throw new Error("Around the selection names only the selected record");
		}
		await page.getByLabel("Color by").first().click();
		await wait(600);
		const options = (await page.getByRole("option").allInnerTexts())
			.map((t) => t.trim())
			.filter(Boolean);
		log.colorBy = options;
		const kind = options.find((o) => /kind/i.test(o)) ?? options[options.length - 1];
		await page.getByRole("option", { name: kind }).first().click();
		await wait(3000);
		await shot(`records-color-${slug(kind)}`);
	});
	const lens = async (card) => {
		await page.goto(log.lensUrls[card], { waitUntil: "domcontentloaded" });
		await wait(5000);
	};
	const into = async (locator) => {
		await locator.scrollIntoViewIfNeeded();
		await wait(1200);
	};
	await step("records-query", async () => {
		await lens("Records & relations");
		const find = page.getByLabel("Find a record").first();
		await find.click();
		await find.fill("a1");
		await wait(800);
		await page.getByRole("option").first().click();
		await wait(3000);
		// Not the sidebar's Query: the one the selected record offers.
		await page
			.getByRole("complementary", { name: "Details" })
			.getByRole("button", { name: "Query", exact: true })
			.click();
		await wait(3000);
		await into(page.getByRole("button", { name: "Run query" }).first());
		await shot("records-query");
		const traverse = page
			.getByRole("button", { name: /^Traverse .* from the selection$/ })
			.first();
		log.traverse = await traverse.innerText();
		await traverse.click();
		await wait(3000);
		await into(page.getByRole("button", { name: "Run query" }).first());
		await shot("records-traverse");
		// A query the engine refuses, typed where the console takes text (a
		// text area or a code editor) and run: what the engine said, and where.
		// An autosizing text area keeps a hidden copy, so only shown fields count.
		await page.locator("textarea:visible, .cm-content:visible").last().click();
		await page.keyboard.press("Control+A");
		await page.keyboard.type("FROM record:document AT VALID 1 KNOWN");
		await page.getByRole("button", { name: "Run query" }).first().click();
		await wait(3000);
		await into(page.getByRole("button", { name: "Run query" }).first());
		await shot("records-refused");
	});
	await step("vectors-points", async () => {
		await lens("Vectors");
		await page.getByRole("button", { name: "Browse points" }).first().click();
		await wait(2500);
		await into(page.getByRole("button", { name: "Hide points" }).first());
		await shot("vectors-points");
		await page
			.locator("table")
			.filter({ hasText: "First numbers" })
			.locator("button")
			.first()
			.click();
		await wait(4000);
		await into(page.getByText("Most similar records", { exact: true }).first());
		await shot("vectors-nearest");
	});
	await step("storage-details", async () => {
		await lens("Storage engine");
		await page.getByRole("button", { name: "Show every engine counter" }).first().click();
		await wait(1500);
		await into(page.getByRole("button", { name: "Hide every engine counter" }).first());
		await shot("storage-counters");
		await page.getByRole("button", { name: "Show details" }).first().click();
		await wait(1500);
		await into(page.getByRole("button", { name: "Hide details" }).first());
		await shot("storage-history");
	});
	await step("models-table", async () => {
		await lens("Data models");
		await page.getByRole("tab", { name: "Browse tables", exact: true }).click();
		await page.getByLabel("Choose a native table").first().click();
		await wait(800);
		const options = (await page.getByRole("option").allInnerTexts())
			.map((t) => t.trim())
			.filter(Boolean);
		log.nativeTables = options;
		const pick = options.find((o) => /relational/.test(o)) ?? options[0];
		await page.getByRole("option", { name: pick }).first().click();
		await wait(1500);
		await page.getByRole("button", { name: "Browse up to 50 rows" }).first().click();
		await wait(3000);
		await into(page.getByRole("button", { name: "Browse up to 50 rows" }).first());
		await shot(`models-${slug(pick.split(" - ")[0])}-rows`);
	});
	// TurboQuant in the Vectors lens (step T1): the empty search generations
	// section, the build form and the request it holds, the built generation,
	// its activation, then exact beside TurboQuant for a selected record and the
	// generation's details. These steps write to the engram, so they follow
	// every lens capture that reads it. A build without the section logs them
	// as failed.
	const dialog = () => page.getByRole("dialog");
	await step("vectors-generations", async () => {
		await lens("Vectors");
		await into(page.getByRole("button", { name: "Build a generation" }).first());
		await shot("vectors-generations-empty");
		await page.getByRole("button", { name: "Build a generation" }).first().click();
		await wait(1200);
		await shot("vectors-build-form");
		await dialog().getByRole("button", { name: "Review the request" }).click();
		await wait(2000);
		await shot("vectors-build-request");
		await dialog().getByRole("button", { name: "Build", exact: true }).click();
		await wait(3000);
		await shot("vectors-build-applied");
		await dialog().getByRole("button", { name: "Done" }).click();
		await wait(1500);
		await page.getByRole("button", { name: "Activate", exact: true }).first().click();
		await wait(2000);
		await shot("vectors-activate-request");
		await dialog().getByRole("button", { name: "Activate", exact: true }).click();
		await wait(3000);
		await dialog().getByRole("button", { name: "Done" }).click();
		await wait(1500);
	});
	await step("vectors-compare", async () => {
		await lens("Vectors");
		await page.getByRole("button", { name: "Browse points" }).first().click();
		await wait(2500);
		await page
			.locator("table")
			.filter({ hasText: "First numbers" })
			.locator("button")
			.first()
			.click();
		await wait(4000);
		// The comparison is taller than the space below the map, so it is
		// brought to the top of the window to show its lists and evidence.
		await page
			.getByText("Exact and approximate, side by side", { exact: true })
			.first()
			.evaluate((element) => element.scrollIntoView({ block: "start" }));
		await wait(1200);
		await shot("vectors-compare");
		await page.getByTitle("Show its digests").first().click();
		await wait(1000);
		await into(page.getByTitle("Show its digests").first());
		await shot("vectors-generation-details");
	});
	// A guide ends each step on the real action, so doing the action is the test.
	const guideCallout = page.getByRole("status", { name: "Explore what your project knows" });
	const details = page.getByRole("complementary", { name: "Details" });
	const atGuideStep = async (number, name) => {
		await wait(1500);
		const shown = await guideCallout.innerText();
		if (!shown.includes(`Step ${number} of 5`)) {
			throw new Error(`expected guide step ${number}, the callout shows: ${shown}`);
		}
		if (name) await shot(name);
	};
	// A row in the details panel. The panel's heading also names the record's cluster.
	const recordRow = (title) =>
		details.getByRole("button", { name: new RegExp(`^${title}\\b`) }).first();
	const startGuide = () => page.getByRole("button", { name: "Start guide", exact: true }).click();
	const leaveGuide = async () => {
		await page.getByRole("button", { name: "Leave guide", exact: true }).click();
		await wait(500);
		if ((await guideCallout.count()) > 0) throw new Error("the guide stayed open after Leave");
	};
	await step("guide-explore-graph", async () => {
		await back();
		await startGuide();
		await atGuideStep(1, "guide-step-1");
		await recordRow("Document a1").click();
		await atGuideStep(2, "guide-step-2");
		await details.getByText("Details", { exact: true }).click();
		await atGuideStep(3, "guide-step-3");
		await recordRow("Document a2").click();
		await atGuideStep(4, "guide-step-4");
		await details.getByRole("button", { name: "Show what is around it" }).click();
		await atGuideStep(5, "guide-step-5");
		await page.getByRole("button", { name: "Finish", exact: true }).click();
		await wait(500);
		if ((await guideCallout.count()) > 0) throw new Error("the guide stayed open after Finish");
	});
	await step("guide-ahead-of-its-steps", async () => {
		await back();
		await open("Knowledge", "Graph");
		await wait(1500);
		await recordRow("Document a1").click();
		await wait(800);
		// The rail keeps the selection, so the guide opens the tab with a record already picked.
		await open("Home", "Home");
		await wait(800);
		await startGuide();
		await atGuideStep(1);
		await details.getByText("Details", { exact: true }).click();
		await atGuideStep(1);
		// Details is already open, so the pick passes step 2 as well.
		await recordRow("Document a2").click();
		await atGuideStep(3);
		await details.getByRole("button", { name: "Show what is around it" }).click();
		await atGuideStep(3);
		// What is around it is already showing, so the pick passes step 4 as well.
		await recordRow("Document a1").click();
		await atGuideStep(5);
		await leaveGuide();
		// Leaving changes nothing the person did.
		await details
			.getByRole("button", { name: "Back to whole engram" })
			.waitFor({ timeout: 3000 });
	});
	await step("guide-away-and-back", async () => {
		await back();
		await startGuide();
		await atGuideStep(1);
		await recordRow("Document a1").click();
		await atGuideStep(2);
		await page.getByRole("button", { name: "Close details" }).click();
		await wait(800);
		await guideCallout.getByText("press Show details").waitFor({ timeout: 3000 });
		await shot("guide-control-hidden");
		await page.getByRole("button", { name: "Show details" }).click();
		await wait(800);
		if ((await guideCallout.getByText("press Show details").count()) > 0) {
			throw new Error("the guide still says its control is hidden");
		}
		await open("Knowledge", "Schema");
		await wait(1000);
		await shot("guide-on-another-tab");
		await guideCallout.getByRole("button", { name: "Back to this step" }).click();
		await wait(1500);
		await page.waitForURL(/\/knowledge\/records$/, { timeout: 3000 });
		await atGuideStep(2);
		await leaveGuide();
	});
	await step("guide-reduced-motion", async () => {
		await page.emulateMedia({ reducedMotion: "reduce" });
		try {
			await back();
			await startGuide();
			await atGuideStep(1);
			const motion = await page.locator("[data-guide-spot]").evaluate((spot) => {
				const style = getComputedStyle(spot);
				return { animation: style.animationName, transition: style.transitionDuration };
			});
			if (motion.animation !== "none" || motion.transition !== "0s") {
				throw new Error(`the guide still moves: ${JSON.stringify(motion)}`);
			}
			await recordRow("Document a1").click();
			await atGuideStep(2);
			await leaveGuide();
		} finally {
			await page.emulateMedia({ reducedMotion: "no-preference" });
		}
	});
	await step("system-instance", async () => {
		await back();
		await open("System", "Instance");
		await wait(3000);
		await shot("panel-advanced-details");
	});
	for (const panel of [
		"What do these words mean?",
		"Explore project knowledge",
		"Manage projects",
	]) {
		await step(`panel ${panel}`, async () => {
			await back();
			await page.getByRole("button", { name: panel }).first().click();
			await wait(3000);
			await shot(`panel-${slug(panel)}`);
			await page.keyboard.press("Escape");
		});
	}
	await step("settings", async () => {
		await back();
		await page.getByRole("button", { name: "Settings", exact: true }).first().click();
		await wait(1500);
		const tabs = await page.locator("[role=dialog] button, [role=dialog] a").allInnerTexts();
		log.settingsTabs = tabs
			.map((t) => t.trim())
			.filter(Boolean)
			.slice(0, 20);
		const SETTINGS = [
			"Preferences",
			"Keybindings",
			"Templates",
			"Database Serving",
			"Backup & Restore",
			"OSS Licenses",
			"About",
		];
		for (const t of SETTINGS) {
			await page.getByText(t, { exact: true }).first().click();
			await wait(1000);
			await shot(`settings-${slug(t)}`);
		}
		await page.keyboard.press("Escape");
	});
	// The project's instance through a stop and a start (step F4a): the panel
	// shows the stopped project, then the instance it started again. A build
	// without per-project rows has no Start, and that step is logged as failed.
	const openEngines = async () => {
		await page.getByRole("button", { name: "Manage projects" }).first().click();
		await wait(2000);
	};
	await step("project-engines-stopped", async () => {
		await back();
		await openEngines();
		await page.getByRole("button", { name: "Stop this project" }).first().click();
		// The record the engine leaves behind is proved first; the row settles once that fails.
		await page
			.getByRole("dialog")
			.getByText("did not prove itself")
			.first()
			.waitFor({ timeout: 60000 });
		await wait(500);
		await shot("project-engines-stopped");
	});
	await step("project-engines-restarted", async () => {
		await page
			.getByRole("dialog")
			.getByRole("button", { name: "Start", exact: true })
			.first()
			.click();
		for (let i = 0; i < 90 && (await servedEngrams()).length === 0; i++) {
			await wait(1000);
		}
		await wait(4000);
		await openEngines();
		await shot("project-engines-restarted");
		await page.keyboard.press("Escape");
	});
	await step("prompt-flight-timeline", async () => {
		await page.goto(workbench.replace(/(\/runtime\/[^/]+).*/, "$1/reasoning/workbench"), {
			waitUntil: "domcontentloaded",
		});
		await page.getByRole("heading", { name: "Prompt workbench", exact: true }).waitFor();
		const prompt = page.getByLabel("Prompt", { exact: true });
		const text = "Inspect the temporary project's documents and relationships.";
		await prompt.fill(text);
		await page
			.getByRole("button", { name: "Launch observe flight", exact: true })
			.click({ timeout: 60_000 });
		if ((await prompt.inputValue()) !== text)
			throw new Error("prompt was lost during session initialization");
		const timeline = page.getByRole("heading", { name: "Recorded events", exact: true });
		await timeline.waitFor({ timeout: 60_000 });
		await timeline.scrollIntoViewIfNeeded();
		await shot("prompt-flight-timeline");
		const flow = page.getByRole("heading", { name: "Recorded event flow", exact: true });
		await flow.scrollIntoViewIfNeeded();
		if (
			(await page
				.getByRole("list", { name: "Recorded flight event sequence" })
				.locator("li")
				.count()) === 0
		)
			throw new Error("The observed flight did not render its returned events");
		await shot("workbench-event-flow");
		const graph = page.getByRole("heading", {
			name: "Documents and relationships",
			exact: true,
		});
		await graph.scrollIntoViewIfNeeded();
		await page.getByRole("button", { name: "Read all-model graph", exact: true }).click();
		await page.getByText(/returned records and .*returned relationships/).waitFor();
		const keyboardRecords = page.getByText("Choose a record using the keyboard", {
			exact: true,
		});
		await keyboardRecords.waitFor();
		await keyboardRecords.evaluate((element) => element.scrollIntoView({ block: "end" }));
		await wait(500);
		await shot("workbench-project-graph");
		const storage = page.getByRole("heading", { name: "rrflowKV storage path", exact: true });
		await storage.evaluate((element) => element.scrollIntoView({ block: "start" }));
		await wait(500);
		await page
			.getByText("Process-local measurements, independent of the graph cursor.")
			.waitFor();
		await shot("workbench-storage-path");
	});
} finally {
	writeFileSync(join(out, "native-capture-log.json"), JSON.stringify(log, null, 1));
	console.log(
		JSON.stringify(
			{ captured: log.captured, failed: log.failed, served: log.served, seed: log.seed },
			null,
			1,
		),
	);
	stopApp();
}
process.exit(log.failed.length ? 1 : 0);
