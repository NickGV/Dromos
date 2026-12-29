import type { ServerLedgerRow, ServerState } from './ServerState';

/** What a key can do: see everything, play (complete, score, buy), change what there is, manage the keys. */
export const SERVER_PERMISSIONS = ['read', 'play', 'edit', 'admin'] as const;
export type ServerPermission = (typeof SERVER_PERMISSIONS)[number];

/** How many days one request of the ledger can cover. */
export const LEDGER_MAX_DAYS = 366;

/** The key Dromos sends, as the server knows it. */
export interface ServerKey {
	/** The name it was created with, such as the device it is for. Never the key itself. */
	readonly name: string;
	readonly permissions: readonly ServerPermission[];
}

/** The user's own game server (M14). Every method rejects only with a `GameServerError`. */
export interface GameServer {
	/** The key of the settings, when the server accepts it. */
	whoAmI(): Promise<ServerKey>;
	/** The game as it is now. The server first closes the days that have passed. */
	state(): Promise<ServerState>;
	/** The rows of the ledger from one day to another, both included, oldest first. At most {@link LEDGER_MAX_DAYS} days. */
	ledger(from: string, to: string): Promise<readonly ServerLedgerRow[]>;
}
