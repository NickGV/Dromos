import { describe, expect, it } from 'vitest';
import { PerfLog } from '../../../src/application/diagnostics/PerfLog';
import type { PaintingShown } from '../../../src/ports';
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

	it('records view openings with how long Obsidian had been running and whether its layout was ready, closings and the first frames', () => {
		const { log } = create();
		log.viewOpened({ sinceStartSeconds: 4.2, layoutReady: false });
		log.viewFrames({ frames: 290, slow: 3, worstMs: 120 }, { supported: true, frames: [{ durationMs: 120, notBlockedMs: 120, blocked: null, dromosWork: [] }] });
		log.viewClosed();
		expect(log.snapshot().viewEvents).toEqual([
			{ at: INSTANT.toISOString(), kind: 'opened', sinceStartSeconds: 4.2, layoutReady: false },
			{ at: INSTANT.toISOString(), kind: 'frames', frames: 290, slow: 3, worstMs: 120, slowFrames: { supported: true, frames: [{ durationMs: 120, notBlockedMs: 120, blocked: null, dromosWork: [] }] }, works: [] },
			{ at: INSTANT.toISOString(), kind: 'closed' },
		]);
	});

	it('records that the WebView cannot tell long animation frames', () => {
		const { log } = create();
		log.viewFrames({ frames: 10, slow: 1, worstMs: 60 }, { supported: false });
		expect(log.snapshot().viewEvents[0]).toMatchObject({ kind: 'frames', slowFrames: { supported: false } });
	});

	describe('Dromos work (perf S11)', () => {
		it('records each measure with its start and duration and hands out copies', () => {
			const { log } = create();
			log.work({ name: 'home first render', startMs: 1200.5, durationMs: 130 });
			log.work({ name: 'markdown render', startMs: 4100, durationMs: 41 });
			const works = log.works();
			expect(works).toEqual([
				{ name: 'home first render', startMs: 1200.5, durationMs: 130 },
				{ name: 'markdown render', startMs: 4100, durationMs: 41 },
			]);
			(works[0] as { durationMs: number }).durationMs = 1;
			expect(log.works()[0]?.durationMs).toBe(130);
		});

		it('turns a time that is not finite or is negative into zero, never NaN', () => {
			const { log } = create();
			log.work({ name: 'markdown render', startMs: Number.NaN, durationMs: -5 });
			expect(log.works()).toEqual([{ name: 'markdown render', startMs: 0, durationMs: 0 }]);
		});

		it('keeps only the newest 40', () => {
			const { log } = create();
			for (let i = 0; i < 50; i++) log.work({ name: 'markdown render', startMs: i, durationMs: 1 });
			expect(log.works()).toHaveLength(40);
			expect(log.works()[0]?.startMs).toBe(10);
		});

		it('keeps the measures of the open, with their start counted from the opening, in the frames event', () => {
			const { log } = create();
			log.viewFrames({ frames: 10, slow: 1, worstMs: 60 }, { supported: false }, [{ name: 'home first render', startMs: 12, durationMs: 90 }]);
			expect(log.snapshot().viewEvents[0]).toMatchObject({ kind: 'frames', works: [{ name: 'home first render', startMs: 12, durationMs: 90 }] });
		});
	});

	it('keeps only the newest 50 spans, 60 requests and 20 view events', () => {
		const { log } = create();
		for (let i = 0; i < 80; i++) {
			log.span(`s${i}`, i, true);
			log.request({ method: 'GET', endpoint: `/e${i}`, status: 200, ms: i });
			log.viewOpened({ sinceStartSeconds: i, layoutReady: true });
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

	describe('paintings shown', () => {
		const wall = { scene: 'wall', theme: 'light' as const, file: 'wall-light.1080x340.webp', box: { width: 384, height: 200, ratio: 2 }, pixelsNeeded: 800 };

		it('records what a scene painted: the scene, the theme, the file, its box and the width it needs', () => {
			const { log } = create();
			log.paintingShown(wall);
			expect(log.snapshot().paintings).toEqual([wall]);
		});

		it('keeps one entry per scene and theme, the latest, in the order the scenes first painted', () => {
			const { log } = create();
			log.paintingShown(wall);
			log.paintingShown({ ...wall, theme: 'dark', file: 'wall-dark.1080x340.webp' });
			log.paintingShown({ ...wall, file: 'wall-light.1920x600.webp', pixelsNeeded: 1800 });
			expect(log.snapshot().paintings.map((entry) => `${entry.scene} ${entry.theme} ${entry.file}`)).toEqual(['wall light wall-light.1920x600.webp', 'wall dark wall-dark.1080x340.webp']);
		});

		it('keeps only the file name of what it is given, never a path, a URL or a query', () => {
			const { log } = create();
			log.paintingShown({ ...wall, file: 'app://abc/C:/Users/me/vault/Dromos/Arte/wall-light.webp?1700000000' });
			expect(log.snapshot().paintings[0]?.file).toBe('wall-light.webp');
		});

		it('keeps a painting without variants as one that needs no width, and never NaN', () => {
			const { log } = create();
			log.paintingShown({ ...wall, box: { width: Number.NaN, height: -1, ratio: 2 }, pixelsNeeded: null });
			expect(log.snapshot().paintings[0]).toMatchObject({ box: { width: 0, height: 0, ratio: 2 }, pixelsNeeded: null });
		});

		it('hands out copies', () => {
			const { log } = create();
			log.paintingShown(wall);
			(log.snapshot().paintings as PaintingShown[]).length = 0;
			expect(log.snapshot().paintings).toHaveLength(1);
		});

		it('starts empty', () => {
			expect(create().log.snapshot().paintings).toEqual([]);
		});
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
