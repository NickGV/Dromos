import type { NewServerTask, ServerGoldMoved, ServerLedgerRow, ServerPlayed, ServerPurchase, ServerPurse, ServerReward, ServerRules, ServerSkill, ServerState, ServerTask, TaskWrite } from './ServerState';

/** What a key can do: see everything, play (complete, score, buy), change what there is, manage the keys. */
export const SERVER_PERMISSIONS = ['read', 'play', 'edit', 'admin'] as const;
export type ServerPermission = (typeof SERVER_PERMISSIONS)[number];

/** How many days one request of the ledger or the purse can cover. */
export const RANGE_MAX_DAYS = 366;

/** How many tasks one request can ask for. */
export const TASKS_MAX_IDS = 100;

const TASK_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Whether the server takes `id` for the id of a task. One it does not take spoils the whole question. */
export function isTaskId(id: string): boolean {
	return TASK_ID.test(id);
}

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
	/** The rows of the ledger from one day to another, both included, oldest first. At most {@link RANGE_MAX_DAYS} days. */
	ledger(from: string, to: string): Promise<readonly ServerLedgerRow[]>;
	/** The gold between two days, as `ledger`, and every offer bought. */
	purse(from: string, to: string): Promise<ServerPurse>;
	/** The tasks with these ids, whatever their state; one the server does not have is left out. At most {@link TASKS_MAX_IDS}. */
	tasks(ids: readonly string[]): Promise<readonly ServerTask[]>;
	/** Tells the stat of a skill and the day it was unlocked, `null` while it is locked. Its XP counts from the day after. */
	putSkill(skill: Pick<ServerSkill, 'id' | 'stat' | 'unlockedOn'>): Promise<void>;
	/** The rules that play from now on. */
	putRules(rules: ServerRules): Promise<void>;
	putTitle(title: string): Promise<void>;
	/** Creates a task, once however many times it has to be sent. A `conflict` with the reason `id_taken` is one that has its id. */
	createTask(task: NewServerTask): Promise<void>;
	/**
	 * Does something with a task, or makes, changes or deletes one. The same `key` is the same write: sent again it is
	 * done once and answers the same. A `conflict` is one the game does not allow, and `not-found` one of a task that is
	 * not there.
	 */
	send(write: TaskWrite, key: string): Promise<ServerPlayed>;
	/**
	 * Buys something for gold, once however many times it has to be sent. A `conflict` says why it was not sold:
	 * `not_enough_gold` or `offer_already_bought`; `not-found` is a reward that is not there any more.
	 */
	buy(purchase: ServerPurchase): Promise<ServerGoldMoved>;
	/** Adds a reward to buy, once however many times it has to be sent. A `conflict` with the reason `id_taken` is one that has its id. */
	createReward(reward: ServerReward): Promise<void>;
	/** Deletes a reward; what was bought stays in the purse. `not-found` is one that is not there any more. */
	deleteReward(id: string): Promise<void>;
}
