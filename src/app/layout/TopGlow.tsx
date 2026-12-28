import classes from "~/shared/ui/layout/top-glow.module.scss";

/** The light at the top of a page that is about Connectome and not about data. */
export const TopGlow = () => (
	<div
		aria-hidden
		className={classes.glow}
	/>
);
