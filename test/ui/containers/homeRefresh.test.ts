import { describe, expect, it } from 'vitest';
import type { GameSnapshot } from '../../../src/application';
import { readAfterSync, vaultWrittenSince, writesOf } from '../../../src/ui/containers/homeRefresh';

const IDLE: GameSnapshot = { status: { kind: 'idle' }, lastSyncedAt: null, character: null, skills: null, events: [], invalidSkills: [], unreadable: [], invalidRules: null };

/** The reads and the visit of a refresh, in the order they were called. */
function steps() {
	const calls: string[] = [];
	return {
		calls,
		readHome: (): Promise<void> => {
			calls.push('home');
			return Promise.resolve();
		},
		readAvatar: (): void => void calls.push('avatar'),
		seeVisit: (): void => void calls.push('visit'),
	};
}

describe('vaultWrittenSince (perf S4)', () => {
	it('reads a game that has never written as zero, and tells a write since the count taken', () => {
		expect(writesOf(IDLE)).toBe(0);
		expect(writesOf({ ...IDLE, writes: 3 })).toBe(3);
		expect(vaultWrittenSince(0, IDLE)).toBe(false);
		expect(vaultWrittenSince(2, { ...IDLE, writes: 2 })).toBe(false);
		expect(vaultWrittenSince(2, { ...IDLE, writes: 3 })).toBe(true);
		expect(vaultWrittenSince(0, { ...IDLE, writes: 1 })).toBe(true);
	});
});

describe('readAfterSync (perf S4)', () => {
	it('reads neither the character nor the avatar again when the sync wrote nothing, and still settles the visit', async () => {
		const run = steps();

		await readAfterSync({ wrote: false, ...run });

		expect(run.calls).toEqual(['visit']);
	});

	it('reads the character, then settles the visit on it, then reads the avatar when the sync wrote', async () => {
		const run = steps();

		await readAfterSync({ wrote: true, ...run });

		expect(run.calls).toEqual(['home', 'visit', 'avatar']);
	});

	it('settles the visit and reads the avatar even when the second read of the character fails', async () => {
		const run = steps();
		const failing = (): Promise<void> => Promise.reject(new Error('vault'));

		await expect(readAfterSync({ wrote: true, ...run, readHome: failing })).rejects.toThrow('vault');

		expect(run.calls).toEqual(['visit', 'avatar']);
	});
});
