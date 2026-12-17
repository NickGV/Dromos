import { describe, expect, it } from 'vitest';
import { frameStats } from '../../../src/application/diagnostics/frameStats';

describe('frameStats', () => {
	it('gives zeros for no timestamps and for a single one, never NaN', () => {
		expect(frameStats([])).toEqual({ frames: 0, slow: 0, worstMs: 0 });
		expect(frameStats([1000])).toEqual({ frames: 0, slow: 0, worstMs: 0 });
	});

	it('counts the frames between timestamps, the gaps over 50 ms and the worst gap', () => {
		const stats = frameStats([0, 16, 32, 100, 116, 120]);
		expect(stats).toEqual({ frames: 5, slow: 1, worstMs: 68 });
	});

	it('does not count a gap of exactly 50 ms as slow', () => {
		expect(frameStats([0, 50, 100, 151])).toEqual({ frames: 3, slow: 1, worstMs: 51 });
	});

	it('ignores timestamps that are not finite numbers', () => {
		expect(frameStats([0, Number.NaN, 16, Number.POSITIVE_INFINITY, 32])).toEqual({ frames: 2, slow: 0, worstMs: 16 });
	});
});
