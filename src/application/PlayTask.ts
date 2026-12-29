import { GameServerError, type GameServer, type TaskPlay } from '../ports';
import type { PendingPlays } from './PendingPlays';
import type { ServedGame } from './ServedGame';
import { statusForFailure, type FailedStatus } from './statusForFailure';
import type { SyncQuests } from './SyncQuests';

/** What came of a play. `title` is that of its task. */
export type PlayOutcome = { readonly play: TaskPlay; readonly title: string } & (
	| { readonly kind: 'played'; readonly xp: number; readonly gold: number; readonly streak: number }
	/** The server does not allow it: the task is gone, its day cannot be changed any more, or the habit is not scored that way. */
	| { readonly kind: 'refused'; readonly reason: 'gone' | 'day-closed' | 'direction' }
	/** The server did not say that it was done. */
	| { readonly kind: 'failed'; readonly status: FailedStatus }
);

export interface PlayTaskDeps {
	readonly server: Pick<GameServer, 'play'>;
	readonly game: Pick<ServedGame, 'last' | 'task' | 'changed'>;
	readonly plays: PendingPlays;
	readonly quests: Pick<SyncQuests, 'redraw'>;
	/** A new idempotency key. */
	readonly newKey: () => string;
}

/**
 * Completes a task of the list, ticks one of its subtasks, takes either back, or scores a habit (H3 S12). The quests show it as soon
 * as this is called, and go back if the server does not do it. They are sent one at a time, in the order they were
 * made: a completion and its undo never cross. Never rejects.
 */
export class PlayTask {
	private before: Promise<unknown> = Promise.resolve();

	constructor(private readonly deps: PlayTaskDeps) {}

	execute(play: TaskPlay): Promise<PlayOutcome> {
		const { game, plays, quests, newKey } = this.deps;
		const title = game.task(play.taskId)?.title ?? '';
		const key = newKey();
		plays.add(play);
		quests.redraw();
		const outcome = this.before.then(() => this.send(play, key, title));
		this.before = outcome;
		return outcome;
	}

	/** Whether some play is still on its way. */
	isBusy(): boolean {
		return !this.deps.plays.isEmpty();
	}

	/** Whether the server has done something that the game this device knows does not hold: what it moved is still to be read. */
	isAhead(): boolean {
		const last = this.deps.game.last();
		return last !== null && this.deps.plays.isAheadOf(last.state);
	}

	private async send(play: TaskPlay, key: string, title: string): Promise<PlayOutcome> {
		const { server, game, plays, quests } = this.deps;
		try {
			const { version, xp, gold, streak } = await server.play(play, key);
			plays.settle(play, version);
			return { kind: 'played', play, title, xp, gold, streak };
		} catch (error) {
			plays.drop(play);
			return { ...refusal(error), play, title };
		} finally {
			// Done, refused or without an answer, the game this device knows is not to be trusted.
			game.changed();
			quests.redraw();
		}
	}
}

function refusal(error: unknown): { readonly kind: 'refused'; readonly reason: 'gone' | 'day-closed' | 'direction' } | { readonly kind: 'failed'; readonly status: FailedStatus } {
	if (error instanceof GameServerError && error.kind === 'not-found') return { kind: 'refused', reason: 'gone' };
	if (error instanceof GameServerError && error.kind === 'conflict') return { kind: 'refused', reason: error.reason === 'direction_not_allowed' ? 'direction' : 'day-closed' };
	return { kind: 'failed', status: statusForFailure(error) };
}
