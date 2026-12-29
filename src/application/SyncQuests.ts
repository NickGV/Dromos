import type { Clock } from '../ports';
import type { QuestSnapshot, QuestState } from './QuestState';
import type { ServedGame } from './ServedGame';
import { questsOn } from './servedQuests';
import { statusForFailure } from './statusForFailure';

export interface SyncQuestsDeps {
	readonly game: Pick<ServedGame, 'last' | 'state'>;
	readonly clock: Clock;
	readonly state: QuestState;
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

	private async run(): Promise<QuestSnapshot> {
		const { game, clock, state, isConfigured } = this.deps;
		const last = game.last();
		// Always from what is remembered: with another account in the settings, the quests of the one before go away.
		state.restore(last && questsOn(last.state, clock.today()), last?.readAt ?? null);
		if (!isConfigured()) {
			state.setStatus({ kind: 'not-configured' });
			return state.snapshot();
		}
		state.setStatus({ kind: 'syncing' });
		try {
			state.recordSuccess(questsOn(await game.state(), clock.today()), clock.now());
		} catch (error) {
			state.setStatus(statusForFailure(error));
		}
		return state.snapshot();
	}
}
