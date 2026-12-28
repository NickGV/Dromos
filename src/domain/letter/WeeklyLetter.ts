/**
 * Esdras's letter about one week (Dromos ADR-024): a `type: dromos-letter` note, one per week. Only
 * Esdras writes it; Dromos reads it and never writes it, not even to say it was read.
 */
export interface WeeklyLetter {
	readonly path: string;
	/** The Sunday its week starts, `YYYY-MM-DD`: what tells one letter from another. */
	readonly start: string;
	/** The Saturday its week ends, `YYYY-MM-DD`. */
	readonly end: string;
	/** The text as Esdras wrote it, Markdown, without the frontmatter; never empty. */
	readonly body: string;
}
