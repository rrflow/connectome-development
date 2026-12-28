import { Box, ScrollArea, Table } from "@mantine/core";
import licenses from "~/shared/assets/data/license-report.json";
import { Link } from "~/shell/settings/tabs/Link";

const COLUMNS = ["Package", "License", "Version", "Author", "Link"];

/** The open-source packages Connectome is built with, from the build's report. */
export const LicensesTab = () => (
	<ScrollArea
		flex={1}
		scrollbars="xy"
		type="always"
	>
		<Box
			m="xs"
			pb={32}
		>
			<Table style={{ whiteSpace: "nowrap" }}>
				<Table.Thead>
					<Table.Tr>
						{COLUMNS.map((column) => (
							<Table.Th key={column}>{column}</Table.Th>
						))}
					</Table.Tr>
				</Table.Thead>
				<Table.Tbody>
					{licenses.map(({ name, licenseType, installedVersion, author, link }) => {
						const page = link.replace(/^git\+/, "");
						return (
							<Table.Tr key={name}>
								{[name, licenseType, installedVersion, author].map(
									(text, index) => (
										<Table.Td key={COLUMNS[index]}>{text}</Table.Td>
									),
								)}
								<Table.Td>
									<Link href={page}>{page}</Link>
								</Table.Td>
							</Table.Tr>
						);
					})}
				</Table.Tbody>
			</Table>
		</Box>
	</ScrollArea>
);
