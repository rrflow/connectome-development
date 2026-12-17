import {
	Alert,
	Button,
	Checkbox,
	Code,
	Group,
	Loader,
	Modal,
	Stack,
	Table,
	Text,
	TextInput,
} from "@mantine/core";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
	type DeletedKind,
	type ProjectDeletionPlan,
	planProjectDeletion,
} from "~/rrflow/projects/deletion";
import { describeRrdError } from "~/rrflow/runtime";
import { formatCount, formatSize } from "~/shared/lib/format";
import { plural } from "~/shared/lib/text";
import { Form } from "~/shared/ui/controls/Form";
import { displayPath } from "./installation/installation-facts";

/** What each kind of deleted path is to a person, in the order they care. */
const KINDS: [DeletedKind, string][] = [
	["data", "Its database: every record, relation, vector and event, with their history"],
	["backups", "Its backups"],
	["restores", "Restores that were prepared, and databases a restore replaced"],
	["credentials", "The keys it is opened with"],
	["records", "Its settings, and what RRFlow wrote about it"],
];

/** What goes, one line for each kind, with how much of it there is. */
function Deleted({ plan }: { plan: ProjectDeletionPlan }) {
	return (
		<Table verticalSpacing={4}>
			<Table.Tbody>
				{KINDS.map(([kind, what]) => {
					const paths = plan.deleted.filter((path) => path.kind === kind);
					if (paths.length === 0) return null;
					const files = paths.reduce((sum, path) => sum + path.files, 0);
					const bytes = paths.reduce((sum, path) => sum + path.bytes, 0);
					return (
						<Table.Tr key={kind}>
							<Table.Td>{what}</Table.Td>
							<Table.Td
								ta="right"
								style={{ whiteSpace: "nowrap" }}
							>
								{formatCount(files)} {plural(files, "file")}, {formatSize(bytes)}
							</Table.Td>
						</Table.Tr>
					);
				})}
			</Table.Tbody>
		</Table>
	);
}

const Kept = ({ plan }: { plan: ProjectDeletionPlan }) => (
	<Stack gap={4}>
		<Text size="sm">
			Your own files stay as they are. So does this in the project's folder:
		</Text>
		{plan.kept.map(({ relative_path, reason }) => (
			<Text
				key={relative_path}
				size="sm"
				c="slate"
				style={{ overflowWrap: "anywhere" }}
			>
				<Code>{relative_path}</Code> {reason}
			</Text>
		))}
	</Stack>
);

interface DeletionProps {
	project: string;
	onDelete: (plan: ProjectDeletionPlan, name: string) => Promise<void>;
	onClose: () => void;
}

function Deletion({ project, onDelete, onClose }: DeletionProps) {
	const [withBackups, setWithBackups] = useState(false);
	const [typed, setTyped] = useState("");
	const read = useQuery({
		queryKey: ["project-deletion", project, withBackups],
		queryFn: () => planProjectDeletion(project, withBackups),
		retry: false,
		// What was true of the folder the last time is not what is deleted now.
		gcTime: 0,
	});
	const remove = useMutation({
		mutationFn: (plan: ProjectDeletionPlan) => onDelete(plan, typed),
		onSuccess: onClose,
		// A refusal means the folder is not what it was: look again.
		onError: () => void read.refetch(),
	});
	const plan = read.data;
	const named = plan !== undefined && typed === plan.name;
	const failure = remove.error ?? read.error;

	return (
		<Form
			onSubmit={() => {
				if (plan && named && !read.isFetching && !remove.isPending) remove.mutate(plan);
			}}
		>
			<Stack>
				<Text style={{ overflowWrap: "anywhere" }}>
					This deletes the project's data in {displayPath(project)} for good. It cannot be
					undone.
				</Text>
				{failure && <Alert color="red">{describeRrdError(failure)}</Alert>}
				{read.isPending && <Loader size="sm" />}
				{plan && (
					<>
						<Deleted plan={plan} />
						<Checkbox
							label="Delete its backups too. Without this their files stay, but RRFlow cannot restore them into a new project yet."
							checked={withBackups}
							disabled={remove.isPending}
							onChange={(event) => setWithBackups(event.currentTarget.checked)}
						/>
						<Kept plan={plan} />
						<TextInput
							label={`Type ${plan.name} to delete it`}
							value={typed}
							autoComplete="off"
							spellCheck={false}
							disabled={remove.isPending}
							onChange={(event) => setTyped(event.currentTarget.value)}
						/>
					</>
				)}
				<Group justify="flex-end">
					<Button
						color="obsidian"
						disabled={remove.isPending}
						onClick={onClose}
					>
						Keep project
					</Button>
					<Button
						type="submit"
						color="red"
						variant="filled"
						disabled={!named || read.isFetching}
						loading={remove.isPending}
					>
						Delete for good
					</Button>
				</Group>
			</Stack>
		</Form>
	);
}

export interface DeleteProjectProps extends Omit<DeletionProps, "project"> {
	/** The project asked about, or none. */
	project: string | undefined;
}

/**
 * Deletes a stopped project's data. The engine says what would go and what
 * would stay, and nothing goes until its whole name is typed.
 */
export const DeleteProject = ({ project, ...does }: DeleteProjectProps) => (
	<Modal
		opened={project !== undefined}
		onClose={does.onClose}
		title="Delete this project's data?"
	>
		{project !== undefined && (
			<Deletion
				key={project}
				project={project}
				{...does}
			/>
		)}
	</Modal>
);
