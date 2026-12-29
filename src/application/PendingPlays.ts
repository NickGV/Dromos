import { addDays } from '../domain';
import type { ServerDaily, ServerState, ServerTodo, TaskPlay } from '../ports';

/** What was done with the tasks and the last state of the server may not hold yet (H3 S12). */
export class PendingPlays {
	/** On their way, in the order they were made. */
	private waiting: readonly TaskPlay[] = [];
	/** Answered, each with the version of the game it left. */
	private settled: readonly { readonly play: TaskPlay; readonly version: number }[] = [];

	add(play: TaskPlay): void {
		this.waiting = [...this.waiting, play];
	}

	/** The server did it, and the game has that version since. */
	settle(play: TaskPlay, version: number): void {
		this.drop(play);
		this.settled = [...this.settled, { play, version }];
	}

	/** It was not done. */
	drop(play: TaskPlay): void {
		this.waiting = this.waiting.filter((other) => other !== play);
	}

	isEmpty(): boolean {
		return this.waiting.length === 0;
	}

	/** Whether the server has done something `state` does not hold. */
	isAheadOf(state: ServerState): boolean {
		return this.settled.some(({ version }) => version > state.version);
	}

	/** The state with everything it does not hold yet. An answer may be older than a play that settled before it came. */
	over(state: ServerState): ServerState {
		this.settled = this.settled.filter(({ version }) => version > state.version);
		return withPlays(state, [...this.settled.map(({ play }) => play), ...this.waiting]);
	}
}

export function withPlays(state: ServerState, plays: readonly TaskPlay[]): ServerState {
	return plays.reduce((before, play) => ({ ...before, tasks: before.tasks.map((task) => (task.id === play.taskId ? played(task, play, before.today) : task)) }), state);
}

function played(task: ServerTodo | ServerDaily, play: TaskPlay, today: string): ServerTodo | ServerDaily {
	if ('itemId' in play) {
		return { ...task, checklist: task.checklist.map((item) => (item.id === play.itemId ? { ...item, done: play.kind === 'tick' } : item)) };
	}
	// The score of a habit changes nothing that is shown but the gold, which the next state brings.
	if (play.kind === 'up' || play.kind === 'down') return task;
	const done = play.kind === 'complete';
	if (task.kind === 'todo') return { ...task, doneOn: done ? play.day : null };
	if (play.day === today) return { ...task, today: { ...task.today, done } };
	return play.day === addDays(today, -1) ? { ...task, yesterday: { ...task.yesterday, done } } : task;
}
