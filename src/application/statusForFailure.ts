import { GameServerError } from '../ports';
import type { SyncStatus } from './QuestState';

/** The statuses a failed request maps to. */
export type FailedStatus = Extract<SyncStatus, { readonly kind: 'offline' | 'unauthorized' | 'rate-limited' | 'error' }>;

/** Maps a failed request to the status the banner shows; anything untyped is `error`. */
export function statusForFailure(error: unknown): FailedStatus {
	if (!(error instanceof GameServerError)) return { kind: 'error' };
	switch (error.kind) {
		case 'offline':
			return { kind: 'offline' };
		// The three are mended in the settings.
		case 'bad-address':
		case 'unauthorized':
		case 'forbidden':
			return { kind: 'unauthorized' };
		case 'rate-limited':
			return { kind: 'rate-limited', retryAfterSeconds: error.retryAfterSeconds };
		default:
			return { kind: 'error' };
	}
}
