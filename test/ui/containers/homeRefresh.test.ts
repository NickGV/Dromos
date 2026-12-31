import { describe, expect, it } from 'vitest';
import { readAfterSync } from '../../../src/ui/containers/homeRefresh';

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

describe('readAfterSync (perf S4)', () => {
	it('reads neither the character nor the avatar again when the game did not move, and still settles the visit', async () => {
		const run = steps();

		await readAfterSync({ moved: false, ...run });

		expect(run.calls).toEqual(['visit']);
	});

	it('reads the character, then settles the visit on it, then reads the avatar when the game moved', async () => {
		const run = steps();

		await readAfterSync({ moved: true, ...run });

		expect(run.calls).toEqual(['home', 'visit', 'avatar']);
	});

	it('settles the visit and reads the avatar even when the second read of the character fails', async () => {
		const run = steps();
		const failing = (): Promise<void> => Promise.reject(new Error('vault'));

		await expect(readAfterSync({ moved: true, ...run, readHome: failing })).rejects.toThrow('vault');

		expect(run.calls).toEqual(['visit', 'avatar']);
	});
});
