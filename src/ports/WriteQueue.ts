import type { TaskWrite } from './ServerState';

/** A write that the server has not answered yet, as the device keeps it. */
export interface WaitingWrite {
	/** Who made it, and on which server: it goes nowhere else. */
	readonly account: string;
	/** The idempotency key it was born with. */
	readonly key: string;
	/** The title of its task, to tell what became of it. */
	readonly title: string;
	readonly write: TaskWrite;
}

/** Why the server did not do a write, and never will. */
export const WRITE_REFUSALS = [
	/** The task is not there any more. */
	'gone',
	/** Its day cannot be changed any more. */
	'day-closed',
	/** The habit is not scored that way. */
	'direction',
	/** The key in the settings does not have the permission. */
	'forbidden',
	/** There is no server in the settings. */
	'no-server',
	'not-valid',
] as const;
export type WriteRefusal = (typeof WRITE_REFUSALS)[number];

/** A write that was refused when nobody was waiting for it: it is still to be told. */
export interface RefusedWrite {
	readonly account: string;
	readonly title: string;
	readonly reason: WriteRefusal;
}

/**
 * The writes this device keeps until the server answers (H3 S13), in the order they were made, also after the
 * application is closed. Each method leaves the entries it does not name as they are. None throws.
 */
export interface WriteQueue {
	waiting(account: string): readonly WaitingWrite[];
	add(entry: WaitingWrite): void;
	/** Puts another one in the place of the one with this key. */
	replace(key: string, entry: WaitingWrite): void;
	remove(key: string): void;
	refuse(refused: RefusedWrite): void;
	/** Gives those of the account, once. */
	takeRefused(account: string): readonly RefusedWrite[];
}
