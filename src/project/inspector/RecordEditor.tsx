import { json, jsonParseLinter } from "@codemirror/lang-json";
import { linter } from "@codemirror/lint";
import { Alert, Badge, Box, Button, Group, Stack, Text } from "@mantine/core";
import { RecordTargetFields } from "~/project/inspector/RecordTargetFields";
import { type RecordForm, useRecordForm } from "~/project/inspector/useRecordForm";
import type { RecordSession } from "~/project/inspector/useRecordRead";
import type { TableDeclaration } from "~/rrflow/client/mutations";
import { iconEdit, iconPlus, iconWarning } from "~/shared/assets/icons";
import { ChangePreview } from "~/shared/ui/change/ChangePreview";
import { CodeEditor } from "~/shared/ui/editor/CodeEditor";
import { Icon } from "~/shared/ui/icon/Icon";
import { useInspector } from "~/shared/ui/inspector/store";
import { SideDrawer } from "~/shared/ui/layout/SideDrawer";
import { Spacer } from "~/shared/ui/layout/Spacer";
import { Label } from "~/shared/ui/text/Label";
import { useSetting } from "~/shell/config/useSetting";

const JSON_EDITING = [json(), linter(jsonParseLinter())];

/** The step the form is at: a preview, or what is done with one. */
function Steps({ form, onDone }: { form: RecordForm; onDone: () => void }) {
	const { change, editing } = form;
	const noun = form.relation ? "relation" : "record";
	const committing = change.busy === "commit";
	const finish = async () => {
		if (await form.commit()) onDone();
	};

	if (!change.preview) {
		return (
			<Button
				variant="gradient"
				disabled={!form.ready}
				loading={change.busy === "preview"}
				onClick={form.preview}
			>
				Preview {editing ? "changes" : noun}
			</Button>
		);
	}
	if (!editing) {
		return (
			<Button
				variant="gradient"
				loading={committing}
				rightSection={<Icon path={iconPlus} />}
				onClick={finish}
			>
				Create {noun}
			</Button>
		);
	}
	return (
		<>
			<Button
				loading={committing}
				onClick={() => void form.commit()}
			>
				Apply
			</Button>
			<Button
				variant="gradient"
				loading={committing}
				onClick={finish}
			>
				Save
			</Button>
		</>
	);
}

export interface RecordEditorProps extends RecordSession {
	tables: TableDeclaration[];
}

/**
 * Writes one record or relation: a new one, a copy, or a new version of one
 * the engine holds. The contents are JSON, typed by the schema's declarations.
 * The engine previews the write, and nothing is written until it is committed.
 */
export function RecordEditor({ client, sessionKey, tables }: RecordEditorProps) {
	const editor = useInspector((state) => state.editor);
	const form = useRecordForm({ client, sessionKey }, tables, editor);
	const [lineNumbers] = useSetting("appearance", "inspectorLineNumbers");
	const { change, editing } = form;
	const refused = change.error ?? form.blocked;
	const close = () => {
		change.discard();
		useInspector.getState().closeEditor();
	};

	return (
		<SideDrawer
			opened={editor !== null}
			onClose={close}
			icon={editing ? iconEdit : iconPlus}
			title={editing ? "Record editor" : "Record creator"}
			rightSection={
				!form.valid && (
					<Badge
						color="red"
						variant="light"
					>
						Invalid content
					</Badge>
				)
			}
		>
			<Stack
				flex={1}
				mih={0}
				gap="md"
			>
				{refused && (
					<Alert
						icon={<Icon path={iconWarning} />}
						color="red.5"
						title={
							change.error
								? "The engine refused this write"
								: "This record cannot be written"
						}
						style={{ whiteSpace: "pre-wrap" }}
					>
						{refused}
					</Alert>
				)}
				<RecordTargetFields
					value={form.target}
					onChange={form.type}
					tables={form.writable}
					relation={form.relation}
					ends={form.ends}
					taken={form.taken}
					locked={editing}
				/>
				<Box
					flex={1}
					pos="relative"
					mih={160}
				>
					<Label>Contents</Label>
					<CodeEditor
						pos="absolute"
						inset="18px 0 0"
						autoFocus
						lineNumbers={lineNumbers}
						extensions={JSON_EDITING}
						value={form.body}
						onChange={(body) => form.type({ body })}
					/>
				</Box>
				{form.problem && !change.preview && (
					<Text
						fz="sm"
						c="red"
					>
						The engine would refuse this: {form.problem}.
					</Text>
				)}
				{change.preview && <ChangePreview preview={change.preview} />}
				<Text
					fz="xs"
					c="slate"
				>
					Values take the type the schema declares; the new version holds from the time
					you preview it.
				</Text>
			</Stack>
			<Group gap="sm">
				{editing && (
					<Button
						color="slate"
						disabled={!form.changed}
						onClick={form.revert}
					>
						Revert changes
					</Button>
				)}
				<Spacer />
				<Steps
					form={form}
					onDone={close}
				/>
			</Group>
		</SideDrawer>
	);
}
