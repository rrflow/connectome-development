import {
	defineLanguageFacet,
	Language,
	LanguageSupport,
	languageDataProp,
} from "@codemirror/language";
import {
	type Input,
	NodeSet,
	NodeType,
	Parser,
	type PartialParse,
	Tree,
	type TreeFragment,
} from "@lezer/common";
import { styleTags, tags } from "@lezer/highlight";
import { classify, type Role } from "../../../rrflow/ql/classify.ts";
import { recordIds } from "../../../rrflow/ql/record-id.ts";
import { readScript } from "../../../rrflow/ql/script.ts";

/*
 * The one rrflowQL language. Its syntax tree is the engine's own reading of a
 * query (`classify`), styled with the tags the editor theme already knows.
 * Nothing here decides whether a query is valid: tokens the engine would refuse
 * are drawn as `Invalid`, and the engine's refusal arrives with the command.
 * A script (`rrflowql({ script: true })`) also has notes and separators, which
 * are the console's and never reach the engine (`../engine/script.ts`).
 */

const ROLE_NODES: Record<Role, string> = {
	keyword: "Keyword",
	family: "Family",
	kind: "Kind",
	reference: "Reference",
	function: "Function",
	field: "Field",
	parameter: "Parameter",
	string: "String",
	number: "Number",
	bool: "Bool",
	null: "Null",
	operator: "Operator",
	punctuation: "Punctuation",
	word: "Word",
};
const ROLES = Object.keys(ROLE_NODES) as Role[];
const RECORD_ID = ROLES.length + 1;
const INVALID = ROLES.length + 2;
const NOTE = ROLES.length + 3;
const SEPARATOR = ROLES.length + 4;
/** A buffer entry is `[type, from, to, size]`; a node's size counts its children's. */
const LEAF = 4;

/**
 * What is registered for this language (completions, for one). CodeMirror
 * finds it through the top node, so the node must name it.
 */
const languageData = defineLanguageFacet({});

const nodes = new NodeSet([
	NodeType.define({
		id: 0,
		name: "Query",
		top: true,
		props: [[languageDataProp, languageData]],
	}),
	...ROLES.map((role, index) => NodeType.define({ id: index + 1, name: ROLE_NODES[role] })),
	NodeType.define({ id: RECORD_ID, name: "RecordId" }),
	NodeType.define({ id: INVALID, name: "Invalid", error: true }),
	NodeType.define({ id: NOTE, name: "Note" }),
	NodeType.define({ id: SEPARATOR, name: "Separator" }),
]).extend(
	styleTags({
		Keyword: tags.keyword,
		Family: tags.typeName,
		"Kind Reference": tags.className,
		Function: tags.function(tags.variableName),
		Field: tags.propertyName,
		Parameter: tags.variableName,
		String: tags.string,
		Number: tags.number,
		Bool: tags.bool,
		Null: tags.null,
		Operator: tags.operator,
		Punctuation: tags.punctuation,
		Word: tags.name,
		Invalid: tags.invalid,
		Note: tags.lineComment,
		Separator: tags.separator,
	}),
);

/**
 * A whole query, read in one pass: queries are short and bounded. A script's
 * queries are read with its notes and separators blanked, which keeps every
 * offset, and the notes and separators are added in their places.
 */
export function buildTree(text: string, offset = 0, script = false): Tree {
	const read = script ? readScript(text) : null;
	const { tokens, comments } = classify(read ? read.masked : text, read?.separators);
	const addresses = new Map(recordIds(tokens).map((span) => [span.token, span]));
	// The engine's own comments are drawn as a script's notes are. A script's
	// dash notes are already blanked, so only block comments and, outside a
	// script, dash comments are found here.
	const extras = [
		...comments.map((comment) => [NOTE, comment.from, comment.to] as const),
		...(read
			? [
					...read.notes.map((note) => [NOTE, note.from, note.to] as const),
					...read.separators.map((at) => [SEPARATOR, at, at + 1] as const),
				]
			: []),
	].sort((a, b) => a[1] - b[1]);
	const buffer: number[] = [];
	let extra = 0;
	const flush = (before: number) => {
		while (extra < extras.length && extras[extra][1] < before) {
			const [type, from, to] = extras[extra++];
			buffer.push(type, offset + from, offset + to, LEAF);
		}
	};
	for (let index = 0; index < tokens.length; index++) {
		flush(tokens[index].from);
		const address = addresses.get(index);
		const count = address ? 3 : 1;
		for (const token of tokens.slice(index, index + count)) {
			const type = token.invalid ? INVALID : ROLES.indexOf(token.role) + 1;
			buffer.push(type, offset + token.from, offset + token.to, LEAF);
		}
		if (address) {
			buffer.push(RECORD_ID, offset + address.from, offset + address.to, LEAF * (count + 1));
			index += count - 1;
		}
	}
	flush(Number.POSITIVE_INFINITY);
	return Tree.build({ buffer, nodeSet: nodes, topID: 0, length: offset + text.length });
}

class RrflowqlParser extends Parser {
	private readonly script: boolean;

	constructor(script: boolean) {
		super();
		this.script = script;
	}

	createParse(
		input: Input,
		_fragments: readonly TreeFragment[],
		ranges: readonly { from: number; to: number }[],
	): PartialParse {
		const from = ranges[0]?.from ?? 0;
		const to = ranges.at(-1)?.to ?? input.length;
		const text = input.read(from, to);
		return {
			parsedPos: to,
			stoppedAt: null,
			stopAt() {},
			advance: () => buildTree(text, from, this.script),
		};
	}
}

export const rrflowqlLanguage = new Language(
	languageData,
	new RrflowqlParser(false),
	[],
	"rrflowql",
);

/** The same language over a script. It shares the data facet, so completions register once. */
const rrflowqlScriptLanguage = new Language(languageData, new RrflowqlParser(true), [], "rrflowql");

/** rrflowQL highlighting for a `CodeEditor`; `script` reads notes and separators too. */
export function rrflowql(options: { script?: boolean } = {}): LanguageSupport {
	return new LanguageSupport(options.script ? rrflowqlScriptLanguage : rrflowqlLanguage);
}
