/** A row of a note's table that could not be read. */
export interface UnreadableNoteRow {
	readonly path: string;
	/** 1-based line of the note. */
	readonly line: number;
	readonly text: string;
}
