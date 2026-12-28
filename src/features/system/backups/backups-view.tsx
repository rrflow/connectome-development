import {
	Alert,
	Badge,
	Button,
	Group,
	Loader,
	Modal,
	SimpleGrid,
	Stack,
	Switch,
	Table,
	Text,
	TextInput,
} from "@mantine/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { RuntimeLensProps } from "~/project/types";
import { describeRrdError } from "~/rrflow/runtime";
import type { RrdBackupView, RrdCoverageView } from "~/rrflow/session";
import { formatCount, formatSize, formatTime, shortDigest } from "~/shared/lib/format";
import { Section } from "~/shared/ui/Section";
import { Stat } from "~/shared/ui/Stat";

/** The native process accepts 1 to 96 ASCII letters, digits, '.', '-' or '_'. */
const LABEL = /^[A-Za-z0-9._-]{1,96}$/;

const COVERAGE_COLOR: Record<RrdCoverageView["coverage"], string> = {
	included: "green",
	referenced_only: "yellow",
	rebuild_required: "blue",
	excluded: "gray",
};

const COVERAGE_TEXT: Record<RrdCoverageView["coverage"], string> = {
	included: "included",
	referenced_only: "referenced only",
	rebuild_required: "rebuilt on restore",
	excluded: "not included",
};

/**
 * Whole-instance backups: the catalogue the engine keeps, a new backup with a
 * label, and a restore into its own verified root beside the engram. A restore
 * never replaces the running engram.
 */
export function BackupsView({ client, sessionKey }: RuntimeLensProps) {
	const queries = useQueryClient();
	const [verify, setVerify] = useState(false);
	const [label, setLabel] = useState("");
	const [restoring, setRestoring] = useState<RrdBackupView | null>(null);
	const catalogue = useQuery({
		queryKey: ["rrd-backups", sessionKey, verify],
		queryFn: () => client.backups(verify),
		retry: false,
	});
	const refresh = () => queries.invalidateQueries({ queryKey: ["rrd-backups", sessionKey] });
	const create = useMutation({
		mutationFn: (text: string) => client.createBackup(text),
		onSuccess: () => {
			setLabel("");
			refresh();
		},
	});
	const restore = useMutation({
		mutationFn: (backup: RrdBackupView) => client.restoreBackup(backup.backup_sha256),
		onSuccess: () => setRestoring(null),
	});
	const trimmed = label.trim();
	const labelError =
		trimmed && !LABEL.test(trimmed)
			? "Up to 96 letters, digits, '.', '-' or '_', with no spaces"
			: undefined;
	const backups = [...(catalogue.data?.backups ?? [])].sort(
		(a, b) => b.created_at_unix_ms - a.created_at_unix_ms,
	);

	return (
		<Stack gap="xl">
			<Section
				title="New backup"
				description="Writes a backup of this instance into the engine's catalogue. Each backup's coverage shows which families of state it carries."
			>
				<Group align="flex-end">
					<TextInput
						flex={1}
						label="Label"
						placeholder="before-schema-change"
						value={label}
						error={labelError}
						onChange={(event) => setLabel(event.currentTarget.value)}
					/>
					<Button
						disabled={!trimmed || Boolean(labelError)}
						loading={create.isPending}
						onClick={() => create.mutate(trimmed)}
					>
						Create backup
					</Button>
				</Group>
				{create.isError && (
					<Alert
						mt="sm"
						color="red"
					>
						{describeRrdError(create.error)}
					</Alert>
				)}
				{create.data && (
					<Alert
						mt="sm"
						color="green"
						title={
							create.data.idempotent_replay
								? "This backup already existed"
								: "Backup created"
						}
					>
						{create.data.backup.label}: {shortDigest(create.data.backup.backup_sha256)},
						catalogue revision {create.data.catalogue_revision}.
					</Alert>
				)}
			</Section>
			<Section
				title="Catalogue"
				description="Newest first. Verifying reads every archive back and checks its digest, which takes longer."
				rightSection={
					<Group>
						<Switch
							label="Verify archives"
							checked={verify}
							onChange={(event) => setVerify(event.currentTarget.checked)}
						/>
						<Button
							variant="light"
							onClick={refresh}
						>
							Refresh
						</Button>
					</Group>
				}
			>
				{catalogue.isPending && <Loader />}
				{catalogue.isError && (
					<Alert color="red">{describeRrdError(catalogue.error)}</Alert>
				)}
				{catalogue.data && (
					<Stack>
						<SimpleGrid cols={{ base: 2, md: 4 }}>
							<Stat
								label="Backups"
								value={formatCount(backups.length)}
							/>
							<Stat
								label="Catalogue revision"
								value={String(catalogue.data.revision)}
							/>
							<Stat
								label="Archives"
								value={
									catalogue.data.archives_verified ? "verified" : "not verified"
								}
							/>
							<Stat
								label="Catalogue digest"
								value={shortDigest(catalogue.data.catalogue_sha256)}
								title={catalogue.data.catalogue_sha256}
							/>
						</SimpleGrid>
						{backups.length === 0 ? (
							<Text c="slate">No backups yet.</Text>
						) : (
							<Table withTableBorder>
								<Table.Thead>
									<Table.Tr>
										<Table.Th>Label</Table.Th>
										<Table.Th>Created</Table.Th>
										<Table.Th>Contents</Table.Th>
										<Table.Th>Coverage</Table.Th>
										<Table.Th />
									</Table.Tr>
								</Table.Thead>
								<Table.Tbody>
									{backups.map((backup) => (
										<BackupRow
											key={backup.backup_sha256}
											backup={backup}
											onRestore={() => {
												restore.reset();
												setRestoring(backup);
											}}
										/>
									))}
								</Table.Tbody>
							</Table>
						)}
					</Stack>
				)}
			</Section>
			<Modal
				opened={restoring !== null}
				onClose={() => setRestoring(null)}
				title={`Restore ${restoring?.label ?? ""}`}
			>
				<Stack>
					<Text>
						The engine restores this backup into its own verified root beside the engram
						and checks it. The running engram is not replaced or changed.
					</Text>
					{restore.isError && (
						<Alert color="red">{describeRrdError(restore.error)}</Alert>
					)}
					<Group justify="flex-end">
						<Button
							variant="default"
							onClick={() => setRestoring(null)}
						>
							Cancel
						</Button>
						<Button
							loading={restore.isPending}
							onClick={() => restoring && restore.mutate(restoring)}
						>
							Restore
						</Button>
					</Group>
				</Stack>
			</Modal>
			{restore.data && (
				<Alert
					color="green"
					title={restore.data.idempotent_replay ? "Already restored" : "Restored"}
					withCloseButton
					onClose={() => restore.reset()}
				>
					Restore {restore.data.restore_id} of {shortDigest(restore.data.backup_sha256)}:{" "}
					{formatCount(restore.data.inventory.runtime_commits)} commits, archive{" "}
					{shortDigest(restore.data.inventory.archive_sha256)}
					{restore.data.reopened ? ", reopened and verified." : "."}
				</Alert>
			)}
		</Stack>
	);
}

function BackupRow({ backup, onRestore }: { backup: RrdBackupView; onRestore: () => void }) {
	const archive = backup.archive;
	return (
		<Table.Tr>
			<Table.Td>
				<Text fw={600}>{backup.label}</Text>
				<Text
					fz="xs"
					c="slate"
					title={backup.backup_sha256}
				>
					{shortDigest(backup.backup_sha256)}
				</Text>
				{!backup.application_complete && (
					<Badge
						color="orange"
						variant="light"
					>
						application incomplete
					</Badge>
				)}
			</Table.Td>
			<Table.Td>{formatTime(backup.created_at_unix_ms)}</Table.Td>
			<Table.Td>
				<Text fz="sm">
					{formatCount(archive.runtime_commits)} commits,{" "}
					{formatCount(archive.runtime_mutations)} mutations
				</Text>
				<Text
					fz="xs"
					c="slate"
				>
					{formatSize(archive.payload_bytes)} to cursor {archive.runtime_cursor}
				</Text>
			</Table.Td>
			<Table.Td>
				<Group gap={4}>
					{backup.coverage.map((entry) => (
						<Badge
							key={entry.family}
							size="sm"
							variant="light"
							color={COVERAGE_COLOR[entry.coverage]}
							title={`${entry.family}: ${COVERAGE_TEXT[entry.coverage]}`}
						>
							{entry.family}
						</Badge>
					))}
				</Group>
			</Table.Td>
			<Table.Td>
				<Button
					size="xs"
					variant="light"
					onClick={onRestore}
				>
					Restore
				</Button>
			</Table.Td>
		</Table.Tr>
	);
}
