import { Button, Group, Modal, Stack, TagsInput, TextInput } from "@mantine/core";
import { useState } from "react";
import { rrflowql } from "~/editor/rrflowql";
import { iconCheck } from "~/shared/assets/icons";
import { newId } from "~/shared/lib/values";
import { Form } from "~/shared/ui/controls/Form";
import { CodeInput } from "~/shared/ui/editor/CodeInput";
import { Icon } from "~/shared/ui/icon/Icon";
import { selectContents } from "~/shared/ui/interaction";
import { Spacer } from "~/shared/ui/layout/Spacer";
import { PrimaryTitle } from "~/shared/ui/text/PrimaryTitle";
import type { SavedQuery } from "~/shell/config/model/queries";
import { useSavedQueryTags } from "~/shell/connections/connections";
import { useConfigStore } from "~/shell/stores/config";

/** A query to keep: a new one has no id yet. */
export type SavedDraft = Omit<SavedQuery, "id"> & { id?: string };

const SCRIPT = rrflowql({ script: true });

function SaveQueryForm({ draft, onClose }: { draft: SavedDraft; onClose: () => void }) {
	const [entry, setEntry] = useState(draft);
	const known = useSavedQueryTags();
	const change = (changes: Partial<SavedDraft>) => setEntry({ ...entry, ...changes });
	const named = entry.name.trim() !== "";
	const save = () => {
		if (!named) return;
		useConfigStore.getState().saveQuery({ ...entry, id: entry.id ?? newId() });
		onClose();
	};

	return (
		<Form onSubmit={save}>
			<Stack>
				<TextInput
					autoFocus
					label="Name"
					spellCheck={false}
					value={entry.name}
					onChange={(event) => change({ name: event.currentTarget.value })}
					onFocus={selectContents}
				/>
				<TagsInput
					label="Labels (optional)"
					data={known}
					value={entry.tags}
					onChange={(tags) => change({ tags })}
				/>
				{entry.id && (
					<CodeInput
						multiline
						label="Query"
						placeholder="FROM record:document AT VALID 0 KNOWN HEAD PROJECT *"
						value={entry.query}
						onChange={(query) => change({ query })}
						extensions={SCRIPT}
					/>
				)}
				<Group>
					<Button
						variant="light"
						onClick={onClose}
					>
						Close
					</Button>
					<Spacer />
					<Button
						type="submit"
						variant="gradient"
						disabled={!named}
						rightSection={<Icon path={iconCheck} />}
					>
						Save
					</Button>
				</Group>
			</Stack>
		</Form>
	);
}

/** Names a query and keeps it, or changes one that is kept. */
export const SaveQueryModal = (props: { draft?: SavedDraft; onClose: () => void }) => (
	<Modal
		// Above the drawer an edit is asked for in.
		zIndex={201}
		opened={props.draft !== undefined}
		onClose={props.onClose}
		trapFocus={false}
		title={<PrimaryTitle>{props.draft?.id ? "Edit saved query" : "Save query"}</PrimaryTitle>}
	>
		{props.draft && (
			<SaveQueryForm
				draft={props.draft}
				onClose={props.onClose}
			/>
		)}
	</Modal>
);
