/**
 * Code copied as highlighted HTML (src/editor/core/highlight-html.ts).
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LRLanguage } from "@codemirror/language";
import { tags as t, tagHighlighter } from "@lezer/highlight";
import { parser } from "@lezer/javascript";
import { escapeHtml, highlightHtml } from "../src/editor/core/highlight-html.ts";
import { rrflowql } from "../src/editor/rrflowql/codemirror/language.ts";

const colors = { background: "#000", text: "#fff" };
const highlighter = tagHighlighter([
	{ tag: t.string, class: "#00ff6e" },
	{ tag: [t.keyword, t.operator], class: "#ec7f3a" },
	{ tag: t.number, class: "#00dbff" },
]);
const javascript = LRLanguage.define({ parser });

/** The text a pasted block reads as, tags removed and entities undone. */
const textOf = (html) =>
	html
		.replace(/<[^>]+>/g, "")
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&amp;/g, "&");

test("escapeHtml escapes what HTML gives meaning", () => {
	assert.equal(
		escapeHtml(`<a href="x">'&'</a>`),
		"&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;",
	);
});

test("coloured spans carry their colour inline and the text is kept whole", () => {
	const code = 'const a = "<b>" + 1;';
	const html = highlightHtml(code, javascript, highlighter, colors);
	assert.ok(html.startsWith('<pre style="background:#000;color:#fff;'));
	assert.match(html, /<span style="color:#ec7f3a">const<\/span>/);
	assert.match(html, /<span style="color:#00ff6e">&quot;&lt;b&gt;&quot;<\/span>/);
	assert.match(html, /<span style="color:#00dbff">1<\/span>/);
	assert.equal(textOf(html), code);
	assert.ok(!html.includes("<b>"));
});

test("rrflowQL is coloured by the one rrflowQL language", () => {
	const code = "SELECT * FROM person WHERE age > 3;";
	const html = highlightHtml(code, rrflowql({ script: true }), highlighter, colors);
	assert.match(html, /<span style="color:#ec7f3a">SELECT<\/span>/);
	assert.equal(textOf(html), code);
});

test("a language that colours nothing copies plain escaped text", () => {
	const html = highlightHtml("a < b\nc", [], highlighter, colors);
	assert.ok(html.endsWith("<code>a &lt; b\nc</code></pre>"));
});

test("Format lays out each query of a pasted script and keeps a query with a note as written", async () => {
	const { layoutScript } = await import("../src/editor/rrflowql/engine/index.ts");
	const laid = layoutScript("SELECT * FROM person WHERE age > 3;\nSELECT * FROM pet;");
	assert.match(laid, /SELECT \*\s*\n\s*FROM person\s*\n\s*WHERE age > 3/);
	const noted = "SELECT * -- keep\nFROM person WHERE age > 3;";
	assert.equal(layoutScript(noted), noted);
});
