import type { Quest } from '../domain';

/**
 * Where the last sync left the quest list. `not-configured` means the address, the user or the key of the
 * server is empty, so no request was made.
 */
export type SyncStatus =
	| { readonly kind: 'idle' }
	| { readonly kind: 'syncing' }
	| { readonly kind: 'synced' }
	| { readonly kind: 'not-configured' }
	| { readonly kind: 'offline' }
	| { readonly kind: 'unauthorized' }
	| { readonly kind: 'rate-limited'; readonly retryAfterSeconds: number | null }
	| { readonly kind: 'error' };

export type SyncStatusKind = SyncStatus['kind'];

/** Statuses that do not come with a fresh quest list. */
export type PendingOrFailedStatus = Exclude<SyncStatus, { readonly kind: 'idle' | 'synced' }>;

/** The quests of a day, and what is left of the day before. */
export interface DayQuests {
	readonly quests: readonly Quest[];
	readonly yesterday: readonly Quest[];
}

/** Immutable view of the session's quests; every change produces a new object. */
export interface QuestSnapshot {
	/** Quests of the last answer of the server, also of an earlier session, or `null` before the first one. */
	readonly quests: readonly Quest[] | null;
	/** The dailies of yesterday that were left undone and can still be marked (H3 S12). */
	readonly yesterday: readonly Quest[];
	/** When the server gave them, or `null` before the first one. */
	readonly lastSyncedAt: Date | null;
	readonly status: SyncStatus;
}

const INITIAL: QuestSnapshot = { quests: null, yesterday: [], lastSyncedAt: null, status: { kind: 'idle' } };

/** The quests of the session. What lasts longer is the game this device remembers (`GameMemory`). */
export class QuestState {
	private current: QuestSnapshot = INITIAL;

	snapshot(): QuestSnapshot {
		return this.current;
	}

	/** Stores a fresh quest list and marks it `synced`. */
	recordSuccess({ quests, yesterday }: DayQuests, syncedAt: Date): void {
		this.current = { quests, yesterday, lastSyncedAt: syncedAt, status: { kind: 'synced' } };
	}

	/** Shows what the device remembers, whatever the status says. */
	restore(day: DayQuests | null, syncedAt: Date | null): void {
		this.current = { ...this.current, quests: day && day.quests, yesterday: day?.yesterday ?? [], lastSyncedAt: syncedAt };
	}

	/** Changes only the status; the last quests and sync time stay untouched. */
	setStatus(status: PendingOrFailedStatus): void {
		this.current = { ...this.current, status };
	}
}
