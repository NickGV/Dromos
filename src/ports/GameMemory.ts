import type { ServerLedgerRow, ServerState } from './ServerState';

/** What this device last heard from the server, to show it before the answer comes and without a connection. */
export interface RememberedGame {
	readonly state: ServerState;
	/** When the server answered it. */
	readonly readAt: Date;
	/** The rows of the last ledger asked and the version of the game they are of; `null` before the first. */
	readonly ledger: { readonly version: number; readonly rows: readonly ServerLedgerRow[] } | null;
}

/**
 * Keeps the last game on this device only (H3 S5), never in the vault. A game belongs to an account, that is
 * a user on a server: for another one there is nothing to remember. Neither method throws.
 */
export interface GameMemory {
	recall(account: string): RememberedGame | null;
	remember(account: string, game: RememberedGame): void;
}
