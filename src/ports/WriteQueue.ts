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
	/** The subtask is not there any more, alone or with its task. */
	'subtask-gone',
	/** Its day cannot be changed any more. */
	'day-closed',
	/** The daily was made on this device and got to the server after that day. */
	'before-created',
	/** The habit is not scored that way. */
	'direction',
	/** The key in the settings does not have the permission. */
	'forbidden',
	/** There is no server in the settings. */
	'no-server',
	'not-valid',
] as const;
export type WriteRefusal = (typeof WRITE_REFUSALS)[number];

/** A write the server has done, with the version of the game it left. */
export interface DoneWrite {
	readonly account: string;
	readonly write: TaskWrite;
	readonly version: number;
}

/** A write that was refused when nobody was waiting for it: it is still to be told. */
export interface RefusedWrite {
	readonly account: string;
	readonly title: string;
	readonly reason: WriteRefusal;
}

/**
 * The writes this device keeps until the server answers and the game it remembers holds them (H3 S13), in the order
 * they were made, also after the application is closed. Each method leaves the entries it does not name as they are. None throws.
 */
export interface WriteQueue {
	waiting(account: string): readonly WaitingWrite[];
	add(entry: WaitingWrite): void;
	/** Puts another one in the place of the one with this key. */
	replace(key: string, entry: WaitingWrite): void;
	remove(key: string): void;
	/** The server did the one with this key and left the game at `version`. */
	settle(key: string, version: number): void;
	/** Those the server did and that were not forgotten. */
	done(account: string): readonly DoneWrite[];
	/** This device remembers the game at `version`, which holds what was done up to it. */
	forget(account: string, version: number): void;
	refuse(refused: RefusedWrite): void;
	/** Gives those of the account, once. */
	takeRefused(account: string): readonly RefusedWrite[];
}
