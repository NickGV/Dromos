import { describe, expect, it } from 'vitest';
import { PerfLog } from '../../../src/application/diagnostics/PerfLog';
import { FixedClock } from '../../fakes/FixedClock';
import { InMemoryDeviceStore } from '../../fakes/InMemoryDeviceStore';

const INSTANT = new Date('2026-12-16T10:00:00.000Z');

function create(initial: Record<string, unknown> = {}) {
	const store = new InMemoryDeviceStore(initial);
	const log = new PerfLog({ now: () => 0, clock: new FixedClock(INSTANT, '2026-12-16'), store });
	return { log, store };
}

describe('PerfLog', () => {
	it('records spans with their outcome and wall-clock time', () => {
		const { log } = create();
		log.span('loadHome', 42, true);
		log.span('syncGame', 900, false);
		expect(log.snapshot().spans).toEqual([
			{ at: INSTANT.toISOString(), name: 'loadHome', ms: 42, ok: true },
			{ at: INSTANT.toISOString(), name: 'syncGame', ms: 900, ok: false },
		]);
	});

	it('records requests with method, endpoint, status and duration', () => {
		const { log } = create();
		log.request({ method: 'GET', endpoint: '/tasks/user', status: 200, ms: 120 });
		log.request({ method: 'POST', endpoint: '/tasks/:id/score/up', status: 'failed', ms: 30000 });
		expect(log.snapshot().requests).toEqual([
			{ at: INSTANT.toISOString(), method: 'GET', endpoint: '/tasks/user', status: 200, ms: 120 },
			{ at: INSTANT.toISOString(), method: 'POST', endpoint: '/tasks/:id/score/up', status: 'failed', ms: 30000 },
		]);
	});

	it('records view openings, closings and the first frames', () => {
		const { log } = create();
		log.viewOpened();
		log.viewFrames({ frames: 290, slow: 3, worstMs: 120 });
		log.viewClosed();
		expect(log.snapshot().viewEvents).toEqual([
			{ at: INSTANT.toISOString(), kind: 'opened' },
			{ at: INSTANT.toISOString(), kind: 'frames', frames: 290, slow: 3, worstMs: 120 },
			{ at: INSTANT.toISOString(), kind: 'closed' },
		]);
	});

	it('keeps only the newest 50 spans, 60 requests and 20 view events', () => {
		const { log } = create();
		for (let i = 0; i < 80; i++) {
			log.span(`s${i}`, i, true);
			log.request({ method: 'GET', endpoint: `/e${i}`, status: 200, ms: i });
			log.viewOpened();
		}
		const snapshot = log.snapshot();
		expect(snapshot.spans).toHaveLength(50);
		expect(snapshot.spans[0]?.name).toBe('s30');
		expect(snapshot.spans[49]?.name).toBe('s79');
		expect(snapshot.requests).toHaveLength(60);
		expect(snapshot.requests[0]?.endpoint).toBe('/e20');
		expect(snapshot.viewEvents).toHaveLength(20);
	});

	it('hands out copies: changing a snapshot never changes the log', () => {
		const { log } = create();
		log.span('loadHome', 1, true);
		const first = log.snapshot();
		(first.spans as unknown[]).length = 0;
		(first.spans as unknown as { ms: number }[]).push({ ms: 9 });
		expect(log.snapshot().spans).toEqual([{ at: INSTANT.toISOString(), name: 'loadHome', ms: 1, ok: true }]);
	});

	it('never records NaN or negative durations', () => {
		const { log } = create();
		log.span('a', Number.NaN, true);
		log.request({ method: 'GET', endpoint: '/x', status: 200, ms: -5 });
		expect(log.snapshot().spans[0]?.ms).toBe(0);
		expect(log.snapshot().requests[0]?.ms).toBe(0);
	});

	describe('plugin loads', () => {
		it('persists each load under perf.loads through the device store', () => {
			const { log, store } = create();
			log.pluginLoaded(350);
			expect(store.writes).toEqual([['perf.loads', [{ at: INSTANT.toISOString(), ms: 350 }]]]);
			expect(log.snapshot().loads).toEqual([{ at: INSTANT.toISOString(), ms: 350 }]);
		});

		it('keeps only the last 10 loads, oldest first', () => {
			const old = Array.from({ length: 10 }, (_, i) => ({ at: `2026-12-0${i % 9 + 1}T00:00:00.000Z`, ms: i }));
			const { log } = create({ 'perf.loads': old });
			log.pluginLoaded(999);
			const loads = log.snapshot().loads;
			expect(loads).toHaveLength(10);
			expect(loads[0]).toEqual(old[1]);
			expect(loads[9]).toEqual({ at: INSTANT.toISOString(), ms: 999 });
		});

		it.each([['a string', 'garbage'], ['a number', 7], ['an object', { ms: 1 }], ['an array of junk', [1, null, 'x', { at: 5, ms: 'a' }, { at: 'ok', ms: Number.NaN }]]])('tolerates %s in storage', (_label, junk) => {
			const { log } = create({ 'perf.loads': junk });
			expect(log.snapshot().loads).toEqual([]);
			expect(() => log.pluginLoaded(10)).not.toThrow();
			expect(log.snapshot().loads).toEqual([{ at: INSTANT.toISOString(), ms: 10 }]);
		});

		it('keeps the valid entries among junk', () => {
			const { log } = create({ 'perf.loads': [null, { at: '2026-12-01T00:00:00.000Z', ms: 5 }, 'x'] });
			expect(log.snapshot().loads).toEqual([{ at: '2026-12-01T00:00:00.000Z', ms: 5 }]);
		});

		it('survives a store that throws', () => {
			const throwing = {
				read: () => {
					throw new Error('boom');
				},
				write: () => {
					throw new Error('boom');
				},
			};
			const log = new PerfLog({ now: () => 0, clock: new FixedClock(INSTANT, '2026-12-16'), store: throwing });
			expect(() => log.pluginLoaded(1)).not.toThrow();
			expect(log.snapshot().loads).toEqual([]);
		});
	});
});
