import { GameServerError, type Clock, type GameServer, type RefusedWrite, type ServerPlayed, type ServerState, type ServerTask, type TaskWrite, type WaitingWrite, type WriteQueue, type WriteRefusal } from '../ports';
import type { ServedGame } from './ServedGame';
import { statusForFailure, type FailedStatus } from './statusForFailure';
import { withWrites } from './taskWrites';

/** What came of a write when it was made. */
export type WriteOutcome =
	| ({ readonly kind: 'done' } & Omit<ServerPlayed, 'version'>)
	/** The server has not said that it was done. It stays on the device and goes out later; `status` is what kept it. */
	| { readonly kind: 'waiting'; readonly status: FailedStatus }
	/** The server does not do it, and it was dropped. */
	| { readonly kind: 'refused'; readonly reason: WriteRefusal };

export interface TaskOutboxDeps {
	readonly server: Pick<GameServer, 'send'>;
	readonly queue: WriteQueue;
	readonly game: Pick<ServedGame, 'last' | 'changed'>;
	readonly clock: Pick<Clock, 'today'>;
	/** Who the settings say is asking, and where. */
	readonly account: () => string;
	/** A new idempotency key. */
	readonly newKey: () => string;
}

const NOTHING_MOVED = { xp: 0, gold: 0, streak: 0 } as const;

/**
 * Sends what is done with the tasks (H3 S13). Each write is on the device from before it is sent until the server
 * answers, and they go one at a time, in the order they were made: a completion and its undo never cross. When the
 * server cannot be asked the rest wait behind; when it refuses one, that one is dropped. Its promises never reject.
 */
export class TaskOutbox {
	private isRunning = false;
	private run: Promise<void> = Promise.resolve();
	/** Those who made a write and wait for its first answer, by its key. */
	private readonly asking = new Map<string, (outcome: WriteOutcome) => void>();

	constructor(private readonly deps: TaskOutboxDeps) {}

	/** Sends a write once those before it are out. `title` tells what became of it if it is refused later. */
	send(write: TaskWrite, title: string): Promise<WriteOutcome> {
		const { queue, account, newKey } = this.deps;
		return new Promise((resolve) => {
			const key = newKey();
			this.asking.set(key, resolve);
			queue.add({ account: account(), key, title, write });
			void this.flush();
		});
	}

	/** Sends what waits, or joins the round already on its way, which also takes what comes meanwhile. `null` when there is nothing to send. */
	flush(): Promise<void> | null {
		if (!this.isRunning) {
			if (this.asking.size === 0 && this.entries().length === 0) return null;
			this.isRunning = true;
			this.run = this.sendAll();
		}
		return this.run;
	}

	/** Whether somebody still waits for the answer to a write. */
	isBusy(): boolean {
		return this.asking.size > 0;
	}

	/** How many writes wait on the device for the server, besides those on their way for the first time. */
	waiting(): number {
		return this.entries().filter(({ key }) => !this.asking.has(key)).length;
	}

	/** Whether the server has done something that the game this device knows does not hold: what it moved is still to be read. */
	isAhead(): boolean {
		const { queue, game, account } = this.deps;
		const last = game.last();
		return last !== null && queue.done(account()).some(({ version }) => version > last.state.version);
	}

	/** The state with everything it does not hold yet. An answer may be older than a write that was done before it came. */
	over(state: ServerState): ServerState {
		const { queue, game, account } = this.deps;
		const last = game.last();
		// Only what this device remembers lets go of them: the state asked about may not be kept.
		if (last) queue.forget(account(), last.state.version);
		const done = queue.done(account()).filter(({ version }) => version > state.version);
		return withWrites(state, [...done, ...this.entries()].map(({ write }) => write));
	}

	/** The task or the habit with that id as this device shows it; `null` when there is none. */
	task(id: string): ServerTask | null {
		const last = this.deps.game.last();
		if (last === null) return null;
		const { tasks, habits } = this.over(last.state);
		return tasks.find((task) => task.id === id) ?? habits.find((habit) => habit.id === id) ?? null;
	}

	/** What was refused with nobody waiting for it, to be told. Each comes out once. */
	takeRefused(): readonly RefusedWrite[] {
		return this.deps.queue.takeRefused(this.deps.account());
	}

	private entries(): readonly WaitingWrite[] {
		return this.deps.queue.waiting(this.deps.account());
	}

	private async sendAll(): Promise<void> {
		// Each one once a round, whatever the store does with what it is told.
		const tried = new Set<string>();
		const next = (): WaitingWrite | undefined => this.entries().find(({ key }) => !tried.has(key));
		let status: FailedStatus | null = null;
		try {
			for (let entry = next(); entry !== undefined && status === null; entry = next()) {
				tried.add(entry.key);
				status = await this.attempt(entry);
			}
		} finally {
			// From the last look at the queue to here nothing else runs, so none that is added is left behind.
			this.isRunning = false;
			const left = [...this.asking.values()];
			this.asking.clear();
			for (const tell of left) tell({ kind: 'waiting', status: status ?? { kind: 'error' } });
		}
	}

	/** Sends one. Answers what keeps the queue from going on, or `null`. */
	private async attempt(entry: WaitingWrite): Promise<FailedStatus | null> {
		const { server, queue, game, account, newKey } = this.deps;
		try {
			const { version, ...moved } = await server.send(entry.write, entry.key);
			this.settle(entry, version, moved);
			return null;
		} catch (error) {
			// The settings changed while it was on its way: who answered may not be who it was for.
			if (account() !== entry.account) return statusForFailure(error);
			const verdict = this.verdictOn(error, entry.write);
			// With a key that may only read, nobody is asking for this one now: it waits for the key to be mended.
			if (verdict === 'wait' || (verdict === 'forbidden' && !this.asking.has(entry.key))) return statusForFailure(error);
			if (verdict === 'done') {
				// Without a version of its own: after everything this device has heard of.
				this.settle(entry, Math.max((game.last()?.state.version ?? 0) + 1, ...queue.done(entry.account).map(({ version }) => version)), NOTHING_MOVED);
			} else if (verdict === 'as-of-today') {
				const key = newKey();
				const tell = this.asking.get(entry.key);
				if (tell) this.asking.set(key, tell);
				this.asking.delete(entry.key);
				queue.replace(entry.key, { ...entry, key, write: { ...entry.write, day: this.todayFor(entry.write) } as TaskWrite });
			} else {
				queue.remove(entry.key);
				if (!this.tell(entry.key, { kind: 'refused', reason: verdict })) queue.refuse({ account: entry.account, title: entry.title, reason: verdict });
			}
			return null;
		} finally {
			// Done, refused or without an answer, the game this device knows is not to be trusted.
			game.changed();
		}
	}

	private settle({ key }: WaitingWrite, version: number, moved: Omit<ServerPlayed, 'version'>): void {
		this.deps.queue.settle(key, version);
		this.tell(key, { kind: 'done', ...moved });
	}

	private tell(key: string, outcome: WriteOutcome): boolean {
		const tell = this.asking.get(key);
		this.asking.delete(key);
		tell?.(outcome);
		return tell !== undefined;
	}

	/** What a failure says of the write itself, or `wait` when it says nothing. */
	private verdictOn(error: unknown, write: TaskWrite): WriteRefusal | 'wait' | 'done' | 'as-of-today' {
		// Not from the network nor from the server: sent again, it would fail the same.
		if (!(error instanceof GameServerError)) return 'not-valid';
		switch (error.kind) {
			case 'not-found':
				if (write.kind === 'tick' || write.kind === 'untick') return 'subtask-gone';
				return write.kind === 'delete' ? 'done' : 'gone';
			case 'conflict':
				return this.verdictOnConflict(error.reason, write);
			case 'not-valid':
				return 'not-valid';
			case 'forbidden':
				return 'forbidden';
			case 'bad-address':
				return 'no-server';
			default:
				return 'wait';
		}
	}

	private verdictOnConflict(reason: string | null, write: TaskWrite): WriteRefusal | 'done' | 'as-of-today' {
		switch (reason) {
			// Nobody else has this id: it is the same task, which arrived before.
			case 'id_taken':
				return write.kind === 'create' ? 'done' : 'not-valid';
			case 'direction_not_allowed':
				return 'direction';
			case 'day_not_allowed':
				return this.isMovable(write) ? 'as-of-today' : 'day-closed';
			// It was made here, and the server has it only since the day it arrived.
			case 'before_created':
				return this.isMovable(write) ? 'as-of-today' : 'before-created';
			case 'day_closed':
			case 'day_in_future':
				return 'day-closed';
			default:
				return 'not-valid';
		}
	}

	/**
	 * Whether it counts the same on the day it arrives, when the server does not take it on its own: a to-do, which is
	 * done once, and the score of a habit, which is of no day. A daily is of its day and no other.
	 */
	private isMovable(write: TaskWrite): boolean {
		return 'day' in write && write.day !== this.todayFor(write) && !this.isDaily(write.taskId);
	}

	/** The day it is for the server, which takes a score only with its date. */
	private todayFor({ kind }: TaskWrite): string {
		return kind === 'up' || kind === 'down' ? this.deps.clock.today() : 'today';
	}

	/** Every daily is in the state or was made here, also one that is about to be deleted. A to-do done before today is in neither. */
	private isDaily(id: string): boolean {
		const { queue, account, game } = this.deps;
		const made = [...queue.done(account()), ...this.entries()].flatMap(({ write }) => (write.kind === 'create' ? [write.task] : []));
		return [...(game.last()?.state.tasks ?? []), ...made].some((task) => task.id === id && task.kind === 'daily');
	}
}
