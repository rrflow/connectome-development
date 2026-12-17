import { Box, Button, Group, Modal, SegmentedControl, Select, Stack, Text } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { useMemo, useState } from "react";
import { highlightHtml } from "~/editor/core/highlight-html";
import { colorNames } from "~/editor/core/theme";
import { iconCopy } from "~/shared/assets/icons";
import { useLanguageExtension } from "~/shared/ui/code/useLanguageExtension";
import { CodeEditor } from "~/shared/ui/editor/CodeEditor";
import { Icon } from "~/shared/ui/icon/Icon";
import { SLIDE_DOWN } from "~/shared/ui/interaction";
import { showError, showInfo } from "~/shared/ui/notices/notify";
import { PrimaryTitle } from "~/shared/ui/text/PrimaryTitle";
import type { ColorScheme } from "~/shared/ui/theme/useColorScheme";
import { useTheme } from "~/shared/ui/theme/useColorScheme";
import type { SyntaxTheme } from "~/shell/config/model/settings";
import { SYNTAX_THEMES } from "~/shell/config/options";
import { useSetting } from "~/shell/config/useSetting";
import { useIntent } from "~/shell/intents/useIntent";

/** What the tool colours; each value is a name `useLanguageExtension` knows. */
const LANGUAGES = [
	{ value: "rrflowql", label: "rrflowQL" },
	{ value: "json", label: "JSON" },
	{ value: "javascript", label: "JavaScript" },
	{ value: "typescript", label: "TypeScript" },
	{ value: "jsx", label: "JSX" },
	{ value: "rust", label: "Rust" },
	{ value: "python", label: "Python" },
	{ value: "go", label: "Go" },
	{ value: "java", label: "Java" },
	{ value: "csharp", label: "C#" },
	{ value: "c", label: "C" },
	{ value: "cpp", label: "C++" },
	{ value: "php", label: "PHP" },
	{ value: "html", label: "HTML" },
	{ value: "yaml", label: "YAML" },
	{ value: "shell", label: "Shell" },
];

/** The block behind the code, from the app's own neutral scale. */
const BLOCK: Record<ColorScheme, { background: string; text: string }> = {
	dark: { background: "#0E1E22", text: "#E3EBEC" },
	light: { background: "#F3F7F7", text: "#16292E" },
};

/** Puts `html` on the clipboard with `text` beside it, or `text` alone where HTML cannot go. */
async function copyHighlighted(html: string, text: string): Promise<boolean> {
	if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) {
		await navigator.clipboard.writeText(text);
		return false;
	}
	await navigator.clipboard.write([
		new ClipboardItem({
			"text/html": new Blob([html], { type: "text/html" }),
			"text/plain": new Blob([text], { type: "text/plain" }),
		}),
	]);
	return true;
}

/**
 * Paste code, pick its language and colours, and copy it as highlighted HTML
 * that pastes coloured into a document, slide or mail, with plain text beside
 * it for places that take only text. Opened from the command palette.
 */
export function HighlightModal() {
	const [isOpen, openHandle] = useDisclosure();
	const appScheme = useTheme();
	const [appSyntax] = useSetting("appearance", "syntaxTheme");
	const [code, setCode] = useState("");
	const [lang, setLang] = useState("rrflowql");
	const [scheme, setScheme] = useState<ColorScheme>(appScheme);
	const [syntax, setSyntax] = useState<SyntaxTheme>(appSyntax);
	const language = useLanguageExtension(lang);

	useIntent("open-highlight-tool", () => {
		setScheme(appScheme);
		setSyntax(appSyntax);
		openHandle.open();
	});

	const html = useMemo(
		() => highlightHtml(code, language, colorNames(scheme, syntax), BLOCK[scheme]),
		[code, language, scheme, syntax],
	);

	const format = async () => {
		const { layoutScript } = await import("~/editor/rrflowql");
		setCode(layoutScript(code));
	};

	const copy = async () => {
		try {
			const coloured = await copyHighlighted(html, code);
			showInfo({
				title: "Copied",
				subtitle: coloured
					? "Highlighted HTML and plain text are on the clipboard"
					: "This window's clipboard takes plain text only, so the code was copied uncoloured",
			});
		} catch (error) {
			showError({ title: "Could not copy", content: error });
		}
	};

	return (
		<Modal
			opened={isOpen}
			onClose={openHandle.close}
			transitionProps={{ transition: SLIDE_DOWN }}
			size="xl"
			title={<PrimaryTitle>Copy highlighted code</PrimaryTitle>}
		>
			<Stack>
				<Group>
					<Select
						aria-label="Language"
						w={160}
						data={LANGUAGES}
						value={lang}
						allowDeselect={false}
						onChange={(value) => value && setLang(value)}
					/>
					<SegmentedControl
						aria-label="Colours for"
						value={scheme}
						onChange={(value) => setScheme(value as ColorScheme)}
						data={[
							{ value: "dark", label: "Dark" },
							{ value: "light", label: "Light" },
						]}
					/>
					<Select
						aria-label="Syntax colours"
						w={120}
						data={SYNTAX_THEMES}
						value={syntax}
						allowDeselect={false}
						onChange={(value) => value && setSyntax(value as SyntaxTheme)}
					/>
					{lang === "rrflowql" && (
						<Button
							variant="light"
							onClick={format}
							disabled={!code.trim()}
						>
							Format
						</Button>
					)}
					<Button
						ml="auto"
						leftSection={<Icon path={iconCopy} />}
						onClick={copy}
						disabled={!code}
					>
						Copy
					</Button>
				</Group>
				<Box
					h={200}
					style={{ border: "1px solid var(--mantine-color-default-border)" }}
				>
					<CodeEditor
						h="100%"
						value={code}
						extensions={language}
						onChange={setCode}
						autoFocus
					/>
				</Box>
				<Text
					fz="sm"
					c="slate"
				>
					What is copied
				</Text>
				<Box
					aria-label="Highlighted preview"
					mah={260}
					style={{ overflow: "auto" }}
					// biome-ignore lint/security/noDangerouslySetInnerHtml: built by highlightHtml, which escapes every character of the code
					dangerouslySetInnerHTML={{ __html: html }}
				/>
			</Stack>
		</Modal>
	);
}
