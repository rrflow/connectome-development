import { Breadcrumbs, type BreadcrumbsProps } from "@mantine/core";
import { AppLink } from "~/shared/ui/text/AppLink";
import classes from "~/shared/ui/text/links.module.scss";

export interface PageBreadcrumbsProps extends Omit<BreadcrumbsProps, "children"> {
	/** From the outermost place to this one, which has no address. */
	items: { label: string; href?: string }[];
}

/** Where a page is, and the way back out. */
export const PageBreadcrumbs = ({ items, ...row }: PageBreadcrumbsProps) => (
	<Breadcrumbs {...row}>
		{items.map(({ label, href }) =>
			href ? (
				<AppLink
					key={label}
					href={href}
					className={classes.crumb}
				>
					{label}
				</AppLink>
			) : (
				<span
					key={label}
					aria-current="page"
					className={classes.crumb}
				>
					{label}
				</span>
			),
		)}
	</Breadcrumbs>
);
