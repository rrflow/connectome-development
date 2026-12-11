import { Badge, Group, Paper, Table, Text } from "@mantine/core";
import {
	type AccessPrincipal,
	type AccessRole,
	actionText,
	effectiveGrants,
	policyText,
	resourceText,
} from "../services/snapshot";

interface AccessGrantsProps {
	principal: AccessPrincipal;
	roles: readonly AccessRole[];
}

/** Everything one principal may do: its own grants, then each role's. */
export function AccessGrants({ principal, roles }: AccessGrantsProps) {
	const grants = effectiveGrants(principal, roles);
	return (
		<Paper p="md">
			<Group gap="xs">
				<Text fw={700}>What {principal.id} may do</Text>
				<Badge
					variant="light"
					color="slate"
				>
					{grants.length}
				</Badge>
			</Group>
			<Text
				fz="sm"
				c="slate"
				mt={4}
			>
				Each line allows one action on everything under a resource. Anything not listed is
				refused. Key rotations so far: {principal.credential_revision - 1}.
			</Text>
			<Table
				fz="sm"
				mt="sm"
				striped
			>
				<Table.Thead>
					<Table.Tr>
						<Table.Th>Action</Table.Th>
						<Table.Th>On</Table.Th>
						<Table.Th>Narrowed to</Table.Th>
						<Table.Th>Comes from</Table.Th>
					</Table.Tr>
				</Table.Thead>
				<Table.Tbody>
					{grants.map(({ grant, through }, index) => (
						<Table.Tr key={`${through ?? "own"}-${grant.action}-${index}`}>
							<Table.Td>{actionText(grant.action)}</Table.Td>
							<Table.Td>{resourceText(grant.resource_prefix)}</Table.Td>
							<Table.Td>{policyText(grant) ?? "everything"}</Table.Td>
							<Table.Td>{through ? `role ${through}` : "its own grant"}</Table.Td>
						</Table.Tr>
					))}
				</Table.Tbody>
			</Table>
		</Paper>
	);
}
