import type { TaskPlay, WriteRefusal } from '../ports';
import type { FailedStatus } from './statusForFailure';
import type { SyncQuests } from './SyncQuests';
import type { TaskOutbox } from './TaskOutbox';

/** What came of a play. `title` is that of its task. */
export type PlayOutcome = { readonly play: TaskPlay; readonly title: string } & (
	| { readonly kind: 'played'; readonly xp: number; readonly gold: number; readonly streak: number }
	/** It is done on this device and goes to the server later (H3 S13). */
	| { readonly kind: 'waiting'; readonly status: FailedStatus }
	| { readonly kind: 'refused'; readonly reason: WriteRefusal }
);

export interface PlayTaskDeps {
	readonly outbox: Pick<TaskOutbox, 'send' | 'task' | 'isBusy' | 'isAhead'>;
	readonly quests: Pick<SyncQuests, 'redraw'>;
}

/**
 * Completes a task of the list, ticks one of its subtasks, takes either back, or scores a habit (H3 S12). The quests
 * show it as soon as this is called, and go back if the server refuses it. Never rejects.
 */
export class PlayTask {
	constructor(private readonly deps: PlayTaskDeps) {}

	async execute(play: TaskPlay): Promise<PlayOutcome> {
		const { outbox, quests } = this.deps;
		const title = outbox.task(play.taskId)?.title ?? '';
		const pending = outbox.send(play, title);
		quests.redraw();
		const outcome = await pending;
		quests.redraw();
		if (outcome.kind !== 'done') return { ...outcome, play, title };
		return { ...outcome, kind: 'played', play, title };
	}

	/** Whether some play is still on its way. */
	isBusy(): boolean {
		return this.deps.outbox.isBusy();
	}

	/** Whether the server has done something that the game this device knows does not hold: what it moved is still to be read. */
	isAhead(): boolean {
		return this.deps.outbox.isAhead();
	}
}
