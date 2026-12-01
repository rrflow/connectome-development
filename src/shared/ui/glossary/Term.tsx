import type { ReactNode } from "react";
import { GLOSSARY, type GlossaryTerm } from "./glossary";
import { Hint } from "./Hint";

export interface TermProps {
	id: GlossaryTerm;
	/** Text to show instead of the term's own name. */
	children?: ReactNode;
}

/** A term with its plain-language meaning one hover away. */
export function Term({ id, children }: TermProps) {
	const entry = GLOSSARY[id];
	return <Hint label={entry.meaning}>{children ?? entry.term}</Hint>;
}
