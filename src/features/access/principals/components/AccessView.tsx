import {
	Alert,
	Badge,
	Box,
	Group,
	Loader,
	Paper,
	SimpleGrid,
	Stack,
	Table,
	Text,
	TextInput,
} from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { describeRrdError } from "~/rrflow/runtime";
import { formatCount, formatTime } from "~/shared/lib/format";
import { Explained } from "~/shared/ui/Explained";
import { Stat } from "~/shared/ui/Stat";
import { PrimaryTitle } from "~/shared/ui/text/PrimaryTitle";
import { readAccess } from "../services/access";
import {
	type AccessPrincipal,
	hasNoEnd,
	matchingPrincipals,
	type PrincipalState,
	principalState,
	type RrdAccess,
} from "../services/snapshot";
import type { AccessTarget } from "./AccessChangeBar";
import { AccessGrants } from "./AccessGrants";
import { AccessPrincipalAdd } from "./AccessPrincipalAdd";
import { AccessPrincipalChange } from "./AccessPrincipalChange";
import { AccessPrincipalKey } from "./AccessPrincipalKey";
import { AccessPrincipalPassword } from "./AccessPrincipalPassword";
import { AccessRoles } from "./AccessRoles";

export interface AccessWorkspace {
	/** The native session the engine calls go through. */
	profile: string;
	sessionKey: string;
	hasSession: boolean;
	/** Whether the signed-in principal may change access; the engine decides, this only hides what it would refuse. */
	canChange: boolean;
}

const STATE: Record<PrincipalState, { label: string; color: string }> = {
	active: { label: "Can sign in", color: "green" },
	disabled: { label: "Disabled", color: "slate" },
	not_yet: { label: "Not yet valid", color: "yellow" },
	expired: { label: "Expired", color: "red" },
};

/**
 * Who may sign in to this project's engine and what they may do: principals,
 * roles, the outside identities bound to a principal and the token issuers the
 * engine accepts. Read only; the engine has no public operation that changes
 * access yet.
 */
export function AccessView({ workspace }: { workspace: AccessWorkspace }) {
	const { profile, sessionKey, hasSession, canChange } = workspace;
	const queryKey = useMemo(() => ["rrd-access", sessionKey], [sessionKey]);
	const access = useQuery({
		queryKey,
		queryFn: () => readAccess(profile),
		enabled: hasSession,
		retry: false,
	});
	const [search, setSearch] = useState("");
	const [opened, setOpened] = useState<string | null>(null);
	const data = access.data;

	return (
		<Stack gap="lg">
			<Box>
				<Explained help="Who may sign in to this project's engine and what each may do. The engine answers this from its own security record and never sends a key or a password. Roles, the roles a principal holds and whether it may sign in can be changed here, and a principal added, given a new key or removed.">
					<PrimaryTitle>Access</PrimaryTitle>
				</Explained>
			</Box>

			{!hasSession && (
				<Text c="slate">Sign in to the project's engine to read its access.</Text>
			)}
			{access.isLoading && (
				<Group>
					<Loader size="sm" />
					<Text c="slate">Reading access from the engine…</Text>
				</Group>
			)}
			{access.isError && (
				<Alert
					color="red"
					title="The engine did not answer"
				>
					{describeRrdError(access.error)}
				</Alert>
			)}
			{data && !data.enforced && (
				<Alert
					color="yellow"
					title="This engine does not enforce access"
				>
					Its security record was never set up, so there is nobody to list.
				</Alert>
			)}
			{data?.enforced && (
				<Enforced
					data={data}
					canChange={canChange}
					target={{ profile, queryKey, revision: data.revision }}
					search={search}
					onSearch={setSearch}
					opened={opened}
					onOpen={setOpened}
				/>
			)}
		</Stack>
	);
}

interface EnforcedProps {
	data: RrdAccess;
	canChange: boolean;
	target: AccessTarget;
	search: string;
	onSearch: (value: string) => void;
	opened: string | null;
	onOpen: (id: string | null) => void;
}

function Enforced({ data, canChange, target, search, onSearch, opened, onOpen }: EnforcedProps) {
	const now = Date.now();
	const shown = matchingPrincipals(data.principals, search);
	const selected = data.principals.find((principal) => principal.id === opened);

	return (
		<>
			<SimpleGrid cols={{ base: 2, md: 5 }}>
				<Stat
					label="Policy revision"
					value={formatCount(data.revision)}
				/>
				<Stat
					label="Principals"
					value={formatCount(data.principals.length)}
				/>
				<Stat
					label="Roles"
					value={formatCount(data.roles.length)}
				/>
				<Stat
					label="Token issuers"
					value={formatCount(data.issuers.length)}
				/>
				<Stat
					label="Bound identities"
					value={formatCount(data.bindings.length)}
				/>
			</SimpleGrid>

			<Paper p="md">
				<Group justify="space-between">
					<Group gap="xs">
						<Text fw={700}>Principals</Text>
						<Badge
							variant="light"
							color="slate"
						>
							{shown.length} of {data.principals.length}
						</Badge>
					</Group>
					<TextInput
						aria-label="Search principals"
						placeholder="Search by name, kind or role"
						value={search}
						onChange={(event) => onSearch(event.currentTarget.value)}
						w={280}
					/>
				</Group>
				<Text
					fz="sm"
					c="slate"
					mt={4}
				>
					A principal is a user, a service or a node that can hold a session. Choose one
					to see everything it may do.
				</Text>
				{shown.length === 0 && (
					<Text
						c="slate"
						mt="sm"
					>
						No principal matched.
					</Text>
				)}
				{shown.length > 0 && (
					<Table
						fz="sm"
						mt="sm"
						striped
						highlightOnHover
					>
						<Table.Thead>
							<Table.Tr>
								<Table.Th>Name</Table.Th>
								<Table.Th>Kind</Table.Th>
								<Table.Th>State</Table.Th>
								<Table.Th>Roles</Table.Th>
								<Table.Th>Own grants</Table.Th>
								<Table.Th>Signs in with</Table.Th>
								<Table.Th>Valid until</Table.Th>
							</Table.Tr>
						</Table.Thead>
						<Table.Tbody>
							{shown.map((principal) => (
								<PrincipalRow
									key={principal.id}
									principal={principal}
									now={now}
									selected={principal.id === opened}
									onOpen={onOpen}
								/>
							))}
						</Table.Tbody>
					</Table>
				)}
			</Paper>

			{selected && (
				<>
					<AccessGrants
						principal={selected}
						roles={data.roles}
					/>
					{canChange && (
						<>
							<AccessPrincipalChange
								target={target}
								principal={selected}
								roles={data.roles}
							/>
							<AccessPrincipalPassword
								target={target}
								principal={selected}
							/>
							<AccessPrincipalKey
								target={target}
								principal={selected}
								access={data}
								onRemoved={() => onOpen(null)}
							/>
						</>
					)}
				</>
			)}

			{canChange && (
				<AccessPrincipalAdd
					target={target}
					access={data}
				/>
			)}

			<AccessRoles
				target={target}
				access={data}
				canChange={canChange}
			/>

			<Paper p="md">
				<Explained help="A token issuer is a service whose signed tokens the engine accepts. A bound identity says which principal a person from that issuer signs in as.">
					<Text fw={700}>Sign-in methods</Text>
				</Explained>
				{data.issuers.length === 0 && data.bindings.length === 0 && (
					<Text
						c="slate"
						mt="sm"
					>
						No outside sign-in is set up; every session is opened with a principal's own
						key.
					</Text>
				)}
				{data.issuers.length > 0 && (
					<Table
						fz="sm"
						mt="sm"
						striped
					>
						<Table.Thead>
							<Table.Tr>
								<Table.Th>Issuer</Table.Th>
								<Table.Th>Audience</Table.Th>
								<Table.Th>Key</Table.Th>
								<Table.Th>State</Table.Th>
								<Table.Th>Valid until</Table.Th>
							</Table.Tr>
						</Table.Thead>
						<Table.Tbody>
							{data.issuers.map((issuer) => (
								<Table.Tr key={issuer.id}>
									<Table.Td>{issuer.issuer}</Table.Td>
									<Table.Td>{issuer.audience}</Table.Td>
									<Table.Td>{issuer.key_id}</Table.Td>
									<Table.Td>{issuer.disabled ? "Disabled" : "Accepted"}</Table.Td>
									<Table.Td>{until(issuer.expires_at_unix_ms)}</Table.Td>
								</Table.Tr>
							))}
						</Table.Tbody>
					</Table>
				)}
				{data.bindings.length > 0 && (
					<Table
						fz="sm"
						mt="sm"
						striped
					>
						<Table.Thead>
							<Table.Tr>
								<Table.Th>Identity</Table.Th>
								<Table.Th>From issuer</Table.Th>
								<Table.Th>Signs in as</Table.Th>
								<Table.Th>State</Table.Th>
							</Table.Tr>
						</Table.Thead>
						<Table.Tbody>
							{data.bindings.map((binding) => (
								<Table.Tr key={binding.id}>
									<Table.Td>{binding.subject}</Table.Td>
									<Table.Td>{binding.issuer}</Table.Td>
									<Table.Td>{binding.principal_id}</Table.Td>
									<Table.Td>
										{binding.disabled ? "Disabled" : "Accepted"}
									</Table.Td>
								</Table.Tr>
							))}
						</Table.Tbody>
					</Table>
				)}
			</Paper>
		</>
	);
}

const until = (unixMs: number) => (hasNoEnd(unixMs) ? "No end date" : formatTime(unixMs));

interface PrincipalRowProps {
	principal: AccessPrincipal;
	now: number;
	selected: boolean;
	onOpen: (id: string | null) => void;
}

function PrincipalRow({ principal, now, selected, onOpen }: PrincipalRowProps) {
	const state = STATE[principalState(principal, now)];
	return (
		<Table.Tr
			aria-selected={selected}
			bg={selected ? "var(--mantine-color-obsidian-light)" : undefined}
			style={{ cursor: "pointer" }}
			onClick={() => onOpen(selected ? null : principal.id)}
		>
			<Table.Td>{principal.id}</Table.Td>
			<Table.Td>{principal.kind}</Table.Td>
			<Table.Td>
				<Badge
					variant="light"
					color={state.color}
				>
					{state.label}
				</Badge>
			</Table.Td>
			<Table.Td>{principal.role_ids.join(", ") || "none"}</Table.Td>
			<Table.Td>{formatCount(principal.grants.length)}</Table.Td>
			<Table.Td>{principal.has_password ? "key or password" : "key"}</Table.Td>
			<Table.Td>{until(principal.expires_at_unix_ms)}</Table.Td>
		</Table.Tr>
	);
}
