/** The kinds of task Dromos shows as quests. */
export type QuestType = 'daily' | 'todo';

/** One subtask of a task (an item of its checklist). */
export interface Subtask {
	/** Its id on the server; absent where it cannot be ticked. */
	readonly id?: string;
	readonly title: string;
	readonly completed: boolean;
}

/** A task's subtasks (its checklist), counted. */
export interface Checklist {
	readonly done: number;
	readonly total: number;
	/** Every subtask in the order of its checklist (missions S5); absent where a source sent only the counts. */
	readonly items?: readonly Subtask[];
}

/** A task as Dromos shows it. It comes from the server, and only the server changes it. */
export interface Quest {
	/** Id of the task on the server. */
	readonly id: string;
	readonly title: string;
	readonly type: QuestType;
	/** Done today (dailies) or done for good (to-dos). */
	readonly completed: boolean;
	/** Skill tags linked to the quest; empty when it has none. */
	readonly skillTags: readonly string[];
	/**
	 * Has to be done today. Dailies: due on its weekday. To-dos: `dueDate` is today
	 * or earlier, derived by `selectTodaysQuests`, so sources may leave it `false`.
	 */
	readonly dueToday: boolean;
	/**
	 * To-dos only: local due date as `YYYY-MM-DD`, in the same time zone as
	 * `Clock.today()`, or `null` when undated. Always `null` for dailies.
	 */
	readonly dueDate: string | null;
	/** Its subtasks; absent when the task has none. */
	readonly checklist?: Checklist;
}
