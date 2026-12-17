import { describe, expect, it } from 'vitest';
import type { PerfSnapshot } from '../../../src/application/diagnostics/PerfLog';
import type { ProbeResults } from '../../../src/application/diagnostics/probeResults';
import { formatPerformanceReport, type PerformanceReportInput } from '../../../src/application/diagnostics/performanceReport';

const AT = '2026-12-16T10:00:00.000Z';
const EMPTY_PERF: PerfSnapshot = { spans: [], requests: [], viewEvents: [], loads: [], paintings: [] };
const NOT_RUN = { ok: false, reason: 'not measured' } as const;
const NO_PROBES: ProbeResults = { device: NOT_RUN, frames: NOT_RUN, vaultReads: NOT_RUN, art: NOT_RUN, video: NOT_RUN };

function report(perf: Partial<PerfSnapshot> = {}, probes: Partial<ProbeResults> = {}): string {
	const input: PerformanceReportInput = { generatedAt: AT, perf: { ...EMPTY_PERF, ...perf }, probes: { ...NO_PROBES, ...probes } };
	return formatPerformanceReport(input);
}

const SECTIONS = ['Device', 'Plugin loads', 'View', 'Use cases', 'Habitica requests', 'Frames', 'Vault reads', 'Art', 'Video'];

function section(text: string, name: string): string {
	const start = text.indexOf(`\n## ${name}\n`);
	expect(start, `section ${name}`).toBeGreaterThanOrEqual(0);
	const next = text.indexOf('\n## ', start + 1);
	return text.slice(start, next === -1 ? undefined : next);
}

describe('formatPerformanceReport', () => {
	it('lists the sections in the specified order, even for an empty log', () => {
		const text = report();
		const positions = SECTIONS.map((name) => text.indexOf(`\n## ${name}\n`));
		expect(positions.every((position) => position >= 0)).toBe(true);
		expect([...positions].sort((a, b) => a - b)).toEqual(positions);
		expect(text.startsWith('# Dromos performance report')).toBe(true);
		expect(text).toContain(AT);
	});

	it('says why each empty section has nothing, and never prints NaN or undefined', () => {
		const text = report();
		expect(section(text, 'Device')).toContain('not measured');
		expect(section(text, 'Plugin loads')).toContain('no loads recorded');
		expect(section(text, 'View')).toContain('view not open');
		expect(section(text, 'Use cases')).toContain('no use case ran');
		expect(section(text, 'Habitica requests')).toContain('no requests');
		expect(section(text, 'Frames')).toContain('not measured');
		expect(section(text, 'Vault reads')).toContain('not measured');
		expect(section(text, 'Art')).toContain('not measured');
		expect(section(text, 'Video')).toContain('not measured');
		expect(text).not.toMatch(/NaN|undefined|null|Infinity/);
	});

	it('shows the failure reason a probe gave', () => {
		expect(section(report({}, { art: { ok: false, reason: 'failed' } }), 'Art')).toContain('failed');
	});

	describe('Plugin loads', () => {
		it('lists each load with its time and whole milliseconds', () => {
			const text = section(report({ loads: [{ at: '2026-12-15T08:00:00.000Z', ms: 349.6 }, { at: AT, ms: 12.2 }] }), 'Plugin loads');
			expect(text).toContain('2026-12-15T08:00:00.000Z: 350 ms');
			expect(text).toContain(`${AT}: 12 ms`);
		});
	});

	describe('View', () => {
		const opened = { at: AT, kind: 'opened' as const, sinceStartSeconds: 42.4, layoutReady: true };
		type FramesEvent = Extract<PerfSnapshot['viewEvents'][number], { kind: 'frames' }>;
		const frames = (slowFrames: FramesEvent['slowFrames'], works: FramesEvent['works'] = []) => ({ at: AT, kind: 'frames' as const, frames: 290, slow: 3, worstMs: 120.4, slowFrames, works });
		const slowFrame = (over: Partial<FramesEvent['slowFrames'] extends infer S ? (S extends { frames: readonly (infer F)[] } ? F : never) : never>) => ({ durationMs: 80, notBlockedMs: 80, blocked: null, dromosWork: [], ...over });

		it('counts openings and closings and lists the first-5-seconds frames', () => {
			const text = section(report({ viewEvents: [opened, frames({ supported: true, frames: [] }), { at: AT, kind: 'closed' }] }), 'View');
			expect(text).toContain('opened 1, closed 1');
			expect(text).toContain('290 frames, 3 over 50 ms, slowest 120 ms');
			expect(text).not.toContain('view not open');
		});

		it('shows how long Obsidian had been running and that its layout was ready', () => {
			const text = section(report({ viewEvents: [opened] }), 'View');
			expect(text).toContain(`${AT}: opened, Obsidian had been running 42 s, workspace layout ready`);
			expect(text).not.toContain('still starting');
		});

		it('adds "Obsidian was still starting" when the layout was not ready', () => {
			const text = section(report({ viewEvents: [{ ...opened, sinceStartSeconds: 3, layoutReady: false }] }), 'View');
			expect(text).toContain('Obsidian had been running 3 s, workspace layout not ready, Obsidian was still starting');
		});

		it('splits each slow frame by what blocked it: script by origin, style and layout, the rest, and the gap that was not blocked', () => {
			const blocked = { blockedMs: 190.2, scriptMs: { dromos: 20, obsidian: 100.2, other: 10, unnamed: 7 }, styleLayoutMs: 30, restMs: 23 };
			const text = section(report({ viewEvents: [frames({ supported: true, frames: [slowFrame({ durationMs: 210.4, notBlockedMs: 20.2, blocked })] })] }), 'View');
			expect(text).toContain('  - 210 ms: blocked 190 ms (script 137 ms: Dromos 20 ms, Obsidian 100 ms, other plugins 10 ms, unnamed 7 ms; style and layout 30 ms; rest 23 ms), not blocked 20 ms');
		});

		it('says a slow frame with no long animation frame over it was not blocked on the main thread', () => {
			const text = section(report({ viewEvents: [frames({ supported: true, frames: [slowFrame({ durationMs: 80 })] })] }), 'View');
			expect(text).toContain('  - 80 ms: not blocked on the main thread (paint, decode or GPU)');
		});

		it('adds the Dromos work that overlaps a slow frame to its line', () => {
			const dromosWork = [{ name: 'home first render' as const, overlapMs: 120.4 }, { name: 'markdown render' as const, overlapMs: 8 }];
			const text = section(report({ viewEvents: [frames({ supported: true, frames: [slowFrame({ durationMs: 150, notBlockedMs: 150, dromosWork })] })] }), 'View');
			expect(text).toContain('  - 150 ms: not blocked on the main thread (paint, decode or GPU); Dromos work in it: home first render 120 ms, markdown render 8 ms');
		});

		it('lists each Dromos measure of the open with its start and its duration', () => {
			const works = [{ name: 'home first render' as const, startMs: 12.4, durationMs: 131.6 }, { name: 'markdown render' as const, startMs: 900, durationMs: 41 }];
			const text = section(report({ viewEvents: [frames({ supported: true, frames: [] }, works)] }), 'View');
			expect(text).toContain('  - Dromos work: home first render, started 12 ms after opening, took 132 ms');
			expect(text).toContain('  - Dromos work: markdown render, started 900 ms after opening, took 41 ms');
		});

		it('lists the Dromos measures even where the WebView cannot attribute slow frames', () => {
			const text = section(report({ viewEvents: [frames({ supported: false }, [{ name: 'home first render', startMs: 5, durationMs: 90 }])] }), 'View');
			expect(text).toContain('Dromos work: home first render, started 5 ms after opening, took 90 ms');
		});

		it('lists the slow frames in the order given', () => {
			const text = section(report({ viewEvents: [frames({ supported: true, frames: [slowFrame({ durationMs: 300 }), slowFrame({ durationMs: 90 })] })] }), 'View');
			expect(text.indexOf('300 ms:')).toBeLessThan(text.indexOf('90 ms:'));
		});

		it('says the WebView does not support long animation frames', () => {
			expect(section(report({ viewEvents: [frames({ supported: false })] }), 'View')).toContain('the WebView does not support long animation frames');
		});

		it('prints no URL, path or plugin name', () => {
			const text = report({ viewEvents: [opened, frames({ supported: true, frames: [slowFrame({ durationMs: 210, blocked: { blockedMs: 15, scriptMs: { dromos: 1, obsidian: 2, other: 3, unnamed: 0 }, styleLayoutMs: 4, restMs: 5 } })] })] });
			expect(text).not.toMatch(/https?:|app:|plugin:|\.js/);
		});
	});

	describe('Use cases', () => {
		it('gives count, median, max and failures per name', () => {
			const spans = [
				{ at: AT, name: 'loadHome', ms: 100, ok: true },
				{ at: AT, name: 'loadHome', ms: 300.4, ok: true },
				{ at: AT, name: 'loadHome', ms: 200, ok: false },
				{ at: AT, name: 'syncGame', ms: 10, ok: true },
				{ at: AT, name: 'syncGame', ms: 20, ok: true },
			];
			const text = section(report({ spans }), 'Use cases');
			expect(text).toContain('loadHome: 3 runs, median 200 ms, max 300 ms, 1 failed');
			expect(text).toContain('syncGame: 2 runs, median 15 ms, max 20 ms, 0 failed');
		});

		it('says "1 run" for a single run', () => {
			expect(section(report({ spans: [{ at: AT, name: 'loadShop', ms: 5, ok: true }] }), 'Use cases')).toContain('loadShop: 1 run, median 5 ms');
		});
	});

	describe('Habitica requests', () => {
		const requests = [
			{ at: AT, method: 'GET', endpoint: '/tasks/user?type=dailys', status: 200 as const, ms: 410.2 },
			{ at: AT, method: 'GET', endpoint: '/tasks/user?type=dailys', status: 429 as const, ms: 90 },
			{ at: AT, method: 'POST', endpoint: '/tasks/:id/score/up', status: 'failed' as const, ms: 15000 },
		];

		it('lists the requests in order, newest last', () => {
			const text = section(report({ requests }), 'Habitica requests');
			const first = text.indexOf('GET /tasks/user?type=dailys 200 410 ms');
			const second = text.indexOf('GET /tasks/user?type=dailys 429 90 ms');
			const third = text.indexOf('POST /tasks/:id/score/up failed 15000 ms');
			expect(first).toBeGreaterThan(-1);
			expect(second).toBeGreaterThan(first);
			expect(third).toBeGreaterThan(second);
		});

		it('summarizes the count per endpoint, the failures and the 429s', () => {
			const text = section(report({ requests }), 'Habitica requests');
			expect(text).toContain('3 requests, 1 failed, 1 rate-limited (429)');
			expect(text).toContain('GET /tasks/user?type=dailys: 2');
			expect(text).toContain('POST /tasks/:id/score/up: 1');
		});
	});

	describe('Device', () => {
		const device: ProbeResults['device'] = {
			ok: true,
			value: {
				obsidianApiVersion: '1.9.10',
				pluginVersion: '0.32.0',
				platform: { desktopApp: false, mobileApp: true, phone: false, tablet: true, ios: true, android: false },
				viewport: { width: 1180, height: 820 },
				devicePixelRatio: 2,
				hardwareConcurrency: { ok: true, value: 6 },
				deviceMemoryGb: { ok: false, reason: 'not supported' },
				heap: { ok: true, value: { usedBytes: 50_000_000, totalBytes: 100_000_000, limitBytes: 4_000_000_000 } },
			},
		};

		it('prints the platform flags, viewport, pixel ratio, cores and versions', () => {
			const text = section(report({}, { device }), 'Device');
			expect(text).toContain('Obsidian API: 1.9.10');
			expect(text).toContain('Dromos: 0.32.0');
			expect(text).toContain('mobile app yes');
			expect(text).toContain('desktop app no');
			expect(text).toContain('tablet yes');
			expect(text).toContain('iOS yes');
			expect(text).toContain('1180 × 820 px');
			expect(text).toContain('Pixel ratio: 2');
			expect(text).toContain('CPU threads: 6');
		});

		it('says "not supported" for what the engine does not expose and sizes the heap in MB', () => {
			const text = section(report({}, { device }), 'Device');
			expect(text).toContain('Device memory: not supported');
			expect(text).toContain('Heap: 50.0 MB used, 100.0 MB allocated, 4000.0 MB limit');
		});
	});

	describe('Frames', () => {
		const sample = (over: Partial<Extract<ProbeResults['frames'], { ok: true }>['value']> = {}): ProbeResults['frames'] => ({
			ok: true,
			value: { frames: 300, slow: 4, worstMs: 83.7, longTasks: { ok: true, value: { count: 2, totalMs: 250.5, worstMs: 180 } }, view: 'visible', ...over },
		});

		it('prints the sample, the long tasks and the view state', () => {
			const text = section(report({}, { frames: sample() }), 'Frames');
			expect(text).toContain('300 frames, 4 over 50 ms, slowest 84 ms');
			expect(text).toContain('Long tasks: 2, total 251 ms, longest 180 ms');
			expect(text).toContain('Dromos view: visible');
		});

		it('says why long tasks or the view are missing', () => {
			const text = section(report({}, { frames: sample({ longTasks: { ok: false, reason: 'not supported' }, view: 'not open' }) }), 'Frames');
			expect(text).toContain('Long tasks: not supported');
			expect(text).toContain('Dromos view: view not open');
		});

		it('explains a sample with no frames', () => {
			const text = section(report({}, { frames: sample({ frames: 0, slow: 0, worstMs: 0 }) }), 'Frames');
			expect(text).toContain('no frames arrived');
		});
	});

	describe('Vault reads', () => {
		it('prints each read with count, unreadable and whole ms, and a failure as failed', () => {
			const text = section(
				report(
					{},
					{
						vaultReads: {
							ok: true,
							value: [
								{ name: 'markdown files', ms: 3.4, outcome: { ok: true, count: 4210 } },
								{ name: 'ledger rows', ms: 85.5, outcome: { ok: true, count: 1234, unreadable: 2 } },
								{ name: 'avatar read', ms: 40, outcome: { ok: true, count: null } },
								{ name: 'books', ms: 12, outcome: { ok: false } },
							],
						},
					},
				),
				'Vault reads',
			);
			expect(text).toContain('markdown files: 4210, 3 ms');
			expect(text).toContain('ledger rows: 1234, 2 unreadable, 86 ms');
			expect(text).toContain('avatar read: done, 40 ms');
			expect(text).toContain('books: failed, 12 ms');
		});
	});

	describe('Art', () => {
		const shown = (scene: string, theme: 'light' | 'dark', file: string, outcome: Extract<ProbeResults['art'], { ok: true }>['value']['images'][number]['outcome'], pixelsNeeded: number | null = 1800) => ({
			scene,
			theme,
			file,
			box: { width: 384, height: 200, ratio: 2.8125 },
			pixelsNeeded,
			outcome,
		});
		const art = (images: Extract<ProbeResults['art'], { ok: true }>['value']['images'], notDecoded = 0): ProbeResults['art'] => ({ ok: true, value: { images, notDecoded } });

		it('prints one line per scene and theme with the file, the box, the width needed and the decode, then the total', () => {
			const text = section(
				report({}, { art: art([shown('wall', 'light', 'wall-light.1920x600.webp', { kind: 'decoded', width: 1920, height: 600, decodeMs: 120.6 }), shown('shop', 'dark', 'shop-dark.png', { kind: 'decoded', width: 1000, height: 500, decodeMs: 8 }, null)]) }),
				'Art',
			);
			expect(text).toContain('wall, light: wall-light.1920x600.webp: box 384 × 200 px at 2.81x, needs 1800 px wide; 1920×600, 4.6 MB decoded, decode 121 ms');
			expect(text).toContain('shop, dark: shop-dark.png: box 384 × 200 px at 2.81x, needs n/a (no variants); 1000×500, 2.0 MB decoded, decode 8 ms');
			expect(text).toContain('Total decoded: 6.6 MB in 2 images');
		});

		it('counts the images it did not decode', () => {
			const text = section(report({}, { art: art([shown('wall', 'light', 'a.webp', { kind: 'decoded', width: 10, height: 10, decodeMs: 1 })], 7) }), 'Art');
			expect(text).toContain('Not decoded: 7 other image files in the art folder');
		});

		it('no longer prints the screen width line', () => {
			const text = section(report({}, { art: art([shown('wall', 'light', 'a.webp', { kind: 'decoded', width: 10, height: 10, decodeMs: 1 })]) }), 'Art');
			expect(text).not.toContain('The screen needs');
		});

		it('reports a timeout and a failure per image and leaves them out of the total', () => {
			const text = section(
				report({}, { art: art([shown('wall', 'light', 'a.webp', { kind: 'timeout' }), shown('desk', 'light', 'b.webp', { kind: 'failed' }), shown('shelf', 'light', 'c.webp', { kind: 'decoded', width: 100, height: 100, decodeMs: 1 })]) }),
				'Art',
			);
			expect(text).toContain('wall, light: a.webp: timeout');
			expect(text).toContain('desk, light: b.webp: failed');
			expect(text).toContain('Total decoded: 0.0 MB in 1 image');
		});

		it('says to open Dromos first when no scene has painted', () => {
			expect(section(report({}, { art: art([], 12) }), 'Art')).toContain('open Dromos first');
		});
	});

	describe('Video', () => {
		const video = (file: Extract<ProbeResults['video'], { ok: true }>['value']['file']): ProbeResults['video'] => ({ ok: true, value: { vp9: 'probably', vp8: '', file } });

		it('prints canPlayType in words and the result of the sample file', () => {
			const text = section(report({}, { video: video({ name: 'landscape.webm', outcome: 'loaded', ms: 420.4 }) }), 'Video');
			expect(text).toContain('VP9: probably');
			expect(text).toContain('VP8: no');
			expect(text).toContain('landscape.webm: loaded in 420 ms');
		});

		it('reports error and timeout, and "no video" when the folder has none', () => {
			expect(section(report({}, { video: video({ name: 'a.webm', outcome: 'error', ms: 5 }) }), 'Video')).toContain('a.webm: error after 5 ms');
			expect(section(report({}, { video: video({ name: 'a.webm', outcome: 'timeout', ms: 5000 }) }), 'Video')).toContain('a.webm: timeout after 5000 ms');
			expect(section(report({}, { video: video(null) }), 'Video')).toContain('no video');
		});
	});

	it('never prints NaN or infinity for non-finite numbers', () => {
		const text = report(
			{ loads: [{ at: AT, ms: Number.NaN }], spans: [{ at: AT, name: 'x', ms: Number.POSITIVE_INFINITY, ok: true }] },
			{ frames: { ok: true, value: { frames: Number.NaN, slow: 0, worstMs: Number.NaN, longTasks: { ok: false, reason: 'not supported' }, view: 'hidden' } } },
		);
		expect(text).not.toMatch(/NaN|Infinity|undefined/);
	});

	it('carries no credentials or note paths: the input types have no field for them', () => {
		// A full report built from every shape the input allows holds only what those types name.
		const text = report(
			{
				requests: [{ at: AT, method: 'GET', endpoint: '/tasks/:id', status: 200, ms: 1 }],
				spans: [{ at: AT, name: 'loadHome', ms: 1, ok: true }],
			},
			{ vaultReads: { ok: true, value: [{ name: 'books', ms: 1, outcome: { ok: true, count: 3 } }] } },
		);
		expect(text).not.toMatch(/x-api|apiToken|api_token|userId|Authorization|\.md\b/i);
		const keysOfInput = Object.keys({ generatedAt: AT, perf: EMPTY_PERF, probes: NO_PROBES });
		expect(keysOfInput).toEqual(['generatedAt', 'perf', 'probes']);
	});
});
