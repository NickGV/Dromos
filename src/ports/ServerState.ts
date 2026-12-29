import type { Difficulty, GameRules, LedgerSource, StatId, XpKind } from '../domain';

/** The shapes of the game as the server answers it (M14): the same names as its contract. Days are `YYYY-MM-DD`. */

interface ServerTaskBase {
	readonly id: string;
	readonly title: string;
	readonly notes: string;
	readonly alias: string | null;
	readonly tags: readonly string[];
	readonly createdOn: string;
	/** `null` while it is not deleted. */
	readonly deletedOn: string | null;
}

export interface ServerChecklistItem {
	readonly id: string;
	readonly title: string;
	readonly done: boolean;
}

interface ServerPlayedTask extends ServerTaskBase {
	readonly difficulty: Difficulty;
	/** The ids of the skills it feeds, from its tags `skill/<id>`. */
	readonly skills: readonly string[];
	readonly checklist: readonly ServerChecklistItem[];
}

export interface ServerTodo extends ServerPlayedTask {
	readonly kind: 'todo';
	readonly dueOn: string | null;
	/** The day it was done, `null` while it is open. */
	readonly doneOn: string | null;
}

export interface ServerDaily extends ServerPlayedTask {
	readonly kind: 'daily';
	/** 0 (Sunday) to 6 (Saturday); none is a daily that is paused. */
	readonly weekdays: readonly number[];
	readonly streak: number;
	readonly today: { readonly due: boolean; readonly done: boolean };
	/** `open` while it can still be completed or undone as of yesterday. */
	readonly yesterday: { readonly due: boolean; readonly done: boolean; readonly open: boolean };
}

export interface ServerHabit extends ServerTaskBase {
	readonly kind: 'habit';
	readonly up: boolean;
	readonly down: boolean;
}

export type ServerTask = ServerTodo | ServerDaily | ServerHabit;

interface NewServerRecord {
	/** Chosen here: the server refuses a second task with it. */
	readonly id: string;
	readonly title: string;
	readonly notes: string;
	/** Names; the server makes the ones it does not have. */
	readonly tags: readonly string[];
}

interface NewServerTaskBase extends NewServerRecord {
	/** Its items, in order. The server chooses the id of one that brings none. */
	readonly checklist: readonly { readonly id?: string; readonly title: string }[];
	/** Easy when it is not said. */
	readonly difficulty?: Difficulty;
}

/** A task to create. */
export type NewServerTask =
	| (NewServerTaskBase & { readonly kind: 'todo'; readonly dueOn?: string })
	| (NewServerTaskBase & { readonly kind: 'daily'; readonly weekdays: ServerDaily['weekdays'] })
	| (NewServerRecord & { readonly kind: 'habit'; readonly up: boolean; readonly down: boolean });

/** The fields of a task to change. */
export interface TaskChanges {
	readonly title?: string;
	readonly notes?: string;
	readonly tags?: readonly string[];
	readonly difficulty?: Difficulty;
	/** `null` takes the day away. */
	readonly dueOn?: string | null;
	readonly weekdays?: ServerDaily['weekdays'];
	/** Whether a habit can be scored for and against. */
	readonly up?: boolean;
	readonly down?: boolean;
	/** The whole list, in order. An item with the id it had keeps its tick. */
	readonly checklist?: readonly { readonly id?: string; readonly title: string }[];
}

/** Something done with a task of the list. `day` is the local day it is for, or `today` for the day it is when it arrives. */
export type TaskPlay =
	| { readonly kind: 'complete' | 'undo'; readonly taskId: string; readonly day: string }
	| { readonly kind: 'tick' | 'untick'; readonly taskId: string; readonly itemId: string }
	/** A habit scored for or against, which cannot be taken back. */
	| { readonly kind: 'up' | 'down'; readonly taskId: string; readonly day: string };

/** What can be done with a task and wait on the device until the server answers (H3 S13). */
export type TaskWrite =
	| TaskPlay
	| { readonly kind: 'create'; readonly task: NewServerTask }
	| { readonly kind: 'edit'; readonly taskId: string; readonly changes: TaskChanges }
	| { readonly kind: 'delete'; readonly taskId: string };

/** What a write moved. */
export interface ServerPlayed {
	/** The version of the game it left. */
	readonly version: number;
	/** Negative when a completion is taken back; 0 when the task was already so, and for a write that earns nothing. */
	readonly xp: number;
	readonly gold: number;
	/** The streak it leaves in a daily; 0 otherwise. */
	readonly streak: number;
}

export interface ServerCharacter {
	readonly xp: number;
	readonly level: number;
	readonly xpIntoLevel: number;
	readonly xpToNext: number;
	readonly title: string | null;
	readonly stats: Readonly<Record<StatId, number>>;
	/** The first day something was done, `null` before it. */
	readonly startedOn: string | null;
	/** The to-dos and the days of dailies done, of all time. */
	readonly completions: number;
}

export interface ServerSkill {
	readonly id: string;
	readonly stat: StatId;
	/** `null` while it is locked. */
	readonly unlockedOn: string | null;
	readonly xp: number;
	/** 0 while it is locked, as the three below are 0 or `null`. */
	readonly level: number;
	readonly xpIntoLevel: number;
	readonly xpToNext: number | null;
	readonly rankIndex: number | null;
	/** The to-dos done with it, also while it was locked. */
	readonly todosDone: number;
}

export interface ServerReward {
	readonly id: string;
	readonly name: string;
	readonly notes: string;
	readonly price: number;
}

/** The rules that play: those of `Rules.md`, without the stages of the figure, which the server does not use. */
export type ServerRules = Omit<GameRules, 'stages'>;

/** Everything a screen needs, in one answer. */
export interface ServerState {
	/** Goes up with each change of the game. */
	readonly version: number;
	/** The local day of the user as the server counts it. */
	readonly today: string;
	readonly timeZone: string;
	readonly character: ServerCharacter;
	readonly gold: number;
	/** The dailies, the open to-dos and the ones done today. */
	readonly tasks: readonly (ServerTodo | ServerDaily)[];
	readonly habits: readonly ServerHabit[];
	readonly tags: readonly string[];
	readonly skills: readonly ServerSkill[];
	readonly rewards: readonly ServerReward[];
	readonly rules: ServerRules;
}

/** One movement of the gold. */
export interface ServerPurseEntry {
	readonly day: string;
	readonly kind: 'purchase' | 'bonus' | 'task' | 'streak' | 'habit' | 'opening';
	readonly what: string;
	/** Negative when it was spent or taken back. */
	readonly gold: number;
	/** The level a bonus paid. */
	readonly level: number | null;
	/** The id of the offer that was bought. */
	readonly offer: string | null;
	readonly taskId: string | null;
	/** The day of the daily it pays for, or the one the score is about. */
	readonly taskDay: string | null;
}

export interface ServerPurse {
	/** The offers bought, of all time: each is sold once. */
	readonly offersBought: readonly string[];
	/** The entries of the days that were asked, in the order they were written. */
	readonly entries: readonly ServerPurseEntry[];
}

/** What is bought: one of the rewards, or an offer of Esdras's, which the server hears of when it is sold. */
export type ServerPurchase = { readonly rewardId: string } | { readonly what: string; readonly price: number; readonly offer: string };

/** What a write did to the gold. */
export interface ServerGoldMoved {
	/** Negative when it was spent or taken back. */
	readonly gold: number;
	/** The gold left. */
	readonly balance: number;
}

/** One row of the ledger: a completion, one taken back, or the bonus of a streak. */
export interface ServerLedgerRow {
	readonly day: string;
	readonly taskId: string;
	readonly title: string;
	readonly kind: XpKind;
	readonly skill: string | null;
	/** Negative when it takes a completion back. */
	readonly xp: number;
	readonly source: LedgerSource;
	readonly n: number;
	/** Written before this server: it came with the import. */
	readonly imported: boolean;
}
