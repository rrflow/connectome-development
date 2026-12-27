import { Alert, Badge, Box, Stack, Table, Text } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { formatCount, formatTime } from "~/shared/lib/format";
import { Explained } from "~/shared/ui/Explained";
import { PrimaryTitle } from "~/shared/ui/text/PrimaryTitle";
import { readProjectBranches } from "./developer";
import { headText, saysFeatureOff, shortCommit, standing } from "./words";

export interface ProjectBranchesProps {
	/** The window's connection to this project's engine. */
	profile: string;
	sessionKey: string;
}

/** How often the branches are read again, in milliseconds. */
const REFRESH = 15_000;

const COLOR = { same: "teal", differs: "orange", none: "gray" } as const;

/** The project's Git branches, as the engine reads them from the project's folder. */
export function ProjectBranches({ profile, sessionKey }: ProjectBranchesProps) {
	const read = useQuery({
		queryKey: ["rrd-project-branches", sessionKey],
		refetchInterval: REFRESH,
		retry: false,
		queryFn: () => readProjectBranches(profile),
	});
	const branches = read.data;
	const off = read.error ? saysFeatureOff(read.error.message) : false;

	return (
		<Stack gap="lg">
			<Box>
				<Explained help="The engine reads the names of the branches and the commit each points at from the project's own folder. It runs no Git program and changes nothing.">
					<PrimaryTitle>Branches</PrimaryTitle>
				</Explained>
				{branches && <Text>{headText(branches)}</Text>}
				{branches && (
					<Text
						c="dimmed"
						size="sm"
					>
						Read {formatTime(branches.read_at_unix_ms)}
					</Text>
				)}
			</Box>
			{off && (
				<Alert title="This feature is off">
					Reading a project's branches is a developer feature, and it is switched off in
					this engine. Turn on "Project branches" under Developer, Features.
				</Alert>
			)}
			{read.error && !off && (
				<Alert
					color="red"
					title="The engine could not read the branches"
				>
					{read.error.message}
				</Alert>
			)}
			{branches?.truncated && (
				<Alert title="Not every branch is shown">
					This repository has more branches than one read returns. The current branch is
					always among those shown.
				</Alert>
			)}
			{branches?.repository && (
				<>
					<Table
						aria-label="Local branches"
						verticalSpacing="xs"
					>
						<Table.Caption>
							{formatCount(branches.branches.length)} local,{" "}
							{formatCount(branches.remote_branches.length)} remote
						</Table.Caption>
						<Table.Thead>
							<Table.Tr>
								<Table.Th>Local branch</Table.Th>
								<Table.Th>Commit</Table.Th>
								<Table.Th>Against its remote branch</Table.Th>
							</Table.Tr>
						</Table.Thead>
						<Table.Tbody>
							{branches.branches.map((branch) => {
								const stands = standing(branch);
								return (
									<Table.Tr key={branch.name}>
										<Table.Td>
											<Text
												span
												fw={branch.current ? 700 : 400}
											>
												{branch.name}
											</Text>{" "}
											{branch.current && <Badge size="sm">Checked out</Badge>}
										</Table.Td>
										<Table.Td ff="monospace">
											{shortCommit(branch.commit)}
										</Table.Td>
										<Table.Td>
											<Badge
												color={COLOR[stands.kind]}
												variant="light"
											>
												{stands.text}
											</Badge>
										</Table.Td>
									</Table.Tr>
								);
							})}
						</Table.Tbody>
					</Table>
					<Table
						aria-label="Remote branches"
						verticalSpacing="xs"
					>
						<Table.Thead>
							<Table.Tr>
								<Table.Th>Remote branch</Table.Th>
								<Table.Th>Commit</Table.Th>
							</Table.Tr>
						</Table.Thead>
						<Table.Tbody>
							{branches.remote_branches.map((branch) => (
								<Table.Tr key={`${branch.remote}/${branch.name}`}>
									<Table.Td>
										{branch.remote}/{branch.name}
									</Table.Td>
									<Table.Td ff="monospace">{shortCommit(branch.commit)}</Table.Td>
								</Table.Tr>
							))}
						</Table.Tbody>
					</Table>
					{branches.worktrees.length > 0 && (
						<Table
							aria-label="Other checkouts"
							verticalSpacing="xs"
						>
							<Table.Thead>
								<Table.Tr>
									<Table.Th>Other checkout of this repository</Table.Th>
									<Table.Th>Branch</Table.Th>
									<Table.Th>Commit</Table.Th>
								</Table.Tr>
							</Table.Thead>
							<Table.Tbody>
								{branches.worktrees.map((worktree) => (
									<Table.Tr key={worktree.name}>
										<Table.Td>{worktree.name}</Table.Td>
										<Table.Td>{worktree.branch ?? "Not on a branch"}</Table.Td>
										<Table.Td ff="monospace">
											{shortCommit(worktree.commit)}
										</Table.Td>
									</Table.Tr>
								))}
							</Table.Tbody>
						</Table>
					)}
				</>
			)}
		</Stack>
	);
}
