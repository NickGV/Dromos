export interface AfterSync {
	/** The game moved after the character and the figure were read, so they may be out of date. */
	readonly moved: boolean;
	readonly readHome: () => Promise<void>;
	readonly readAvatar: () => void;
	readonly seeVisit: () => void;
}

/**
 * What the home reads again once the game sync has settled (perf S4). The character and the figure
 * only when the game moved. The visit is settled either way, on the character as it stands, after the second
 * read when there is one, so the bar and the walker set off once, to the final values. It runs even when that
 * read fails.
 */
export async function readAfterSync({ moved, readHome, readAvatar, seeVisit }: AfterSync): Promise<void> {
	try {
		if (moved) await readHome();
	} finally {
		seeVisit();
		if (moved) readAvatar();
	}
}
