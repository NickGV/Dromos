import type { Clock, ServerState } from '../ports';
import type { DayQuests, QuestSnapshot, QuestState } from './QuestState';
import type { ServedGame } from './ServedGame';
import { habitsOf, questsOfYesterday, questsOn, stateOn } from './servedQuests';
import { statusForFailure } from './statusForFailure';
import type { TaskOutbox } from './TaskOutbox';

export interface SyncQuestsDeps {
	readonly game: Pick<ServedGame, 'last' | 'state'>;
	readonly clock: Clock;
	readonly state: QuestState;
	/** What was done here and the server may not have told yet (S12, S13). */
	readonly outbox: Pick<TaskOutbox, 'over' | 'waiting'>;
	/** True when the address, the user and the key of the server are set. */
	readonly isConfigured: () => boolean;
}

/**
 * Brings today's quests from the server and records the outcome in the quest state (D1). What this device
 * remembers shows from the start, with its hour, and stays after a failure (D3, H3 S5). Never rejects.
 */
export class SyncQuests {
	private inFlight: Promise<QuestSnapshot> | null = null;

	constructor(private readonly deps: SyncQuestsDeps) {}

	/**
	 * Runs one sync, or returns the one already running. The state reads `syncing`, with the remembered
	 * quests, as soon as this returns, so a caller can render it before awaiting.
	 */
	execute(): Promise<QuestSnapshot> {
		this.inFlight ??= this.run().finally(() => {
			this.inFlight = null;
		});
		return this.inFlight;
	}

	/** Shows the quests this device knows, with what was done since. No request; the status stays as it is. */
	redraw(): void {
		const last = this.deps.game.last();
		this.deps.state.restore(last && this.questsOf(last.state), last?.readAt ?? null);
	}

	private questsOf(state: ServerState): DayQuests {
		const { outbox, clock } = this.deps;
		const now = outbox.over(stateOn(state, clock.today()));
		return { quests: questsOn(now), yesterday: questsOfYesterday(now), habits: habitsOf(now), waiting: outbox.waiting() };
	}

	private async run(): Promise<QuestSnapshot> {
		const { game, clock, state, isConfigured } = this.deps;
		// Always from what is remembered: with another account in the settings, the quests of the one before go away.
		this.redraw();
		if (!isConfigured()) {
			state.setStatus({ kind: 'not-configured' });
			return state.snapshot();
		}
		state.setStatus({ kind: 'syncing' });
		try {
			state.recordSuccess(this.questsOf(await game.state()), clock.now());
		} catch (error) {
			// Something of what waited may be out all the same.
			this.redraw();
			state.setStatus(statusForFailure(error));
		}
		return state.snapshot();
	}
}
