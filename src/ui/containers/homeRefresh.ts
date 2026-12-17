import type { GameSnapshot } from '../../application';

/** How many times the game had written to the vault by `snapshot`; a game that never has reads as zero. */
export function writesOf(snapshot: GameSnapshot): number {
	return snapshot.writes ?? 0;
}

/** Whether the game wrote to the vault after the count `before` was taken (perf S4). */
export function vaultWrittenSince(before: number, snapshot: GameSnapshot): boolean {
	return writesOf(snapshot) !== before;
}

export interface AfterSync {
	/** The game sync, or a rebuild meanwhile, wrote to the vault, so the character and the figure may have changed. */
	readonly wrote: boolean;
	readonly readHome: () => Promise<void>;
	readonly readAvatar: () => void;
	readonly seeVisit: () => void;
}

/**
 * What the home reads again once the game sync has settled (perf S4). The character and the figure
 * only when the sync wrote: a sync that changed nothing leaves the notes as the opening read them. The
 * visit is settled either way, on the character as it stands, after the second read when there is one, so the bar and the
 * walker set off once, to the final values. It runs even when that read fails.
 */
export async function readAfterSync({ wrote, readHome, readAvatar, seeVisit }: AfterSync): Promise<void> {
	try {
		if (wrote) await readHome();
	} finally {
		seeVisit();
		if (wrote) readAvatar();
	}
}
