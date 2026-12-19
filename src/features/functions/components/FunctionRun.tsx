import { Alert, Button, Group, Stack, Text } from "@mantine/core";
import { useMutation } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { runFunction } from "~/rrflow/functions/calls";
import { describeRrdError } from "~/rrflow/runtime";
import { formatCount, shortDigest } from "~/shared/lib/format";
import { CodeBlock } from "~/shared/ui/code/CodeBlock";
import { useLanguageExtension } from "~/shared/ui/code/useLanguageExtension";
import { CodeEditor } from "~/shared/ui/editor/CodeEditor";
import { parseJson } from "../services/drafts";

export interface FunctionRunProps {
	profile: string;
	id: string;
	/** True while the editor holds changes the engine does not have yet. */
	unsaved: boolean;
}

/**
 * Runs the stored function on an input a person types. The engine runs it in
 * its sandbox and keeps a receipt, so what is shown is what the engine did.
 */
export function FunctionRun({ profile, id, unsaved }: FunctionRunProps) {
	const [input, setInput] = useState("null");
	const parsed = useMemo(() => parseJson(input), [input]);
	const extensions = useLanguageExtension("json");
	const run = useMutation({
		mutationFn: (value: unknown) => runFunction(profile, id, value),
	});

	return (
		<Stack gap="sm">
			<Text fz="sm">
				The input, as JSON. The engine checks it against the function's input shape.
			</Text>
			<CodeEditor
				value={input}
				onChange={setInput}
				extensions={extensions}
				mih={72}
				data-testid="function-input"
			/>
			{!parsed.ok && (
				<Text
					fz="xs"
					c="red"
				>
					The input cannot be read, so nothing will run: {parsed.error}
				</Text>
			)}
			<Group>
				<Button
					disabled={!parsed.ok}
					loading={run.isPending}
					onClick={() => parsed.ok && run.mutate(parsed.value)}
				>
					Run
				</Button>
				{unsaved && (
					<Text
						fz="xs"
						c="slate"
					>
						This runs the saved function, not the changes above.
					</Text>
				)}
			</Group>
			{run.isError && (
				<Alert
					color="red"
					title="The function did not give an answer"
				>
					{describeRrdError(run.error)}
				</Alert>
			)}
			{run.data && (
				<Stack
					gap="xs"
					data-testid="function-output"
				>
					<CodeBlock
						lang="json"
						value={JSON.stringify(run.data.output, null, 2)}
					/>
					<Text
						fz="xs"
						c="slate"
					>
						Catalogue revision {run.data.catalogue_revision}. Fuel{" "}
						{formatCount(run.data.fuel_consumed)}, interrupts{" "}
						{formatCount(run.data.interrupts_consumed)}. Receipt{" "}
						{shortDigest(run.data.receipt_sha256)}.
					</Text>
				</Stack>
			)}
		</Stack>
	);
}
