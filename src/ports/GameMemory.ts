import type { ServerLedgerRow, ServerPurse, ServerState, ServerTask } from './ServerState';

/** An answer and the version of the game it is of: while the game has not moved it need not be asked again. */
export interface OfVersion {
	readonly version: number;
}

/** What this device last heard from the server, to show it before the answer comes and without a connection. */
export interface RememberedGame {
	readonly state: ServerState;
	/** When the server answered it. */
	readonly readAt: Date;
	/** The parts asked on their own, each `null` until it is. */
	readonly ledger: (OfVersion & { readonly rows: readonly ServerLedgerRow[] }) | null;
	readonly purse: (OfVersion & ServerPurse) | null;
	/** The tasks the notes name that are not in the state, and the ids the server does not have. */
	readonly linked: (OfVersion & { readonly tasks: readonly ServerTask[]; readonly unknown: readonly string[] }) | null;
}

/**
 * Keeps the last game on this device only (H3 S5), never in the vault. A game belongs to an account, that is
 * a user on a server: for another one there is nothing to remember. Neither method throws.
 */
export interface GameMemory {
	recall(account: string): RememberedGame | null;
	remember(account: string, game: RememberedGame): void;
}
