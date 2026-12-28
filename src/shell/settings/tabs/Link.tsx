import clsx from "clsx";
import type { AnchorHTMLAttributes } from "react";
import { adapter } from "~/platform/current-adapter";
import { iconHelp } from "~/shared/assets/icons";
import { Icon } from "~/ui/icon/Icon";
import classes from "~/ui/text/links.module.scss";

export interface LinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
	href: string;
}

/** A link that leaves Connectome, opened in the person's own browser. */
export const Link = ({ href, className, ...anchor }: LinkProps) => (
	<a
		{...anchor}
		href={href}
		className={className ?? classes.link}
		onClick={(event) => {
			event.preventDefault();
			void adapter.openUrl(href);
		}}
	/>
);

/** A link to where a thing is explained. */
export const LearnMore = ({ className, children, ...link }: LinkProps) => (
	<Link
		{...link}
		className={clsx(classes.learn, className)}
		style={{
			display: "flex",
			alignItems: "center",
			gap: "var(--mantine-spacing-sm)",
			fontWeight: 500,
		}}
	>
		<Icon path={iconHelp} />
		{children}
	</Link>
);
