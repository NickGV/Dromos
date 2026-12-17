import { describe, expect, it } from 'vitest';
import { observeLongAnimationFrames } from '../../../src/adapters/obsidian/longAnimationFrames';

type Entry = { startTime: number; duration: number; styleAndLayoutStart: number; scripts: { duration: number; sourceURL: string }[] };

/** A window whose PerformanceObserver supports `entryTypes` and lets the test deliver entries. */
function fakeWindow(entryTypes: string[], options: { throwOnObserve?: boolean } = {}) {
	const state = { callback: null as ((list: { getEntries: () => Entry[] }) => void) | null, queued: [] as Entry[], observed: [] as unknown[], disconnected: 0 };
	class FakeObserver {
		static supportedEntryTypes = entryTypes;
		constructor(callback: (list: { getEntries: () => Entry[] }) => void) {
			state.callback = callback;
		}
		observe(init: unknown): void {
			if (options.throwOnObserve) throw new Error('refused');
			state.observed.push(init);
		}
		takeRecords(): Entry[] {
			const taken = state.queued;
			state.queued = [];
			return taken;
		}
		disconnect(): void {
			state.disconnected += 1;
		}
	}
	const win = { PerformanceObserver: FakeObserver } as unknown as Window;
	return { win, state, deliver: (...entries: Entry[]) => state.callback?.({ getEntries: () => entries }) };
}

const entry = (startTime: number, duration: number, sourceURL: string): Entry => ({ startTime, duration, styleAndLayoutStart: 0, scripts: [{ duration: duration / 2, sourceURL }] });

describe('observeLongAnimationFrames', () => {
	it('is not supported where the WebView has no long-animation-frame entries', () => {
		const { win } = fakeWindow(['longtask']);
		const observation = observeLongAnimationFrames(win, 'dromos');
		expect(observation.supported).toBe(false);
		expect(observation.stop()).toEqual([]);
	});

	it('is not supported when the observer refuses the entry type', () => {
		const { win } = fakeWindow(['long-animation-frame'], { throwOnObserve: true });
		expect(observeLongAnimationFrames(win, 'dromos').supported).toBe(false);
	});

	it('is not supported without a PerformanceObserver', () => {
		expect(observeLongAnimationFrames({} as Window, 'dromos').supported).toBe(false);
	});

	it('observes long-animation-frame entries and reduces them to times by origin', () => {
		const { win, state, deliver } = fakeWindow(['long-animation-frame']);
		const observation = observeLongAnimationFrames(win, 'dromos');
		expect(observation.supported).toBe(true);
		expect(state.observed).toEqual([{ type: 'long-animation-frame' }]);
		deliver(entry(100, 80, 'plugin:dromos'), entry(300, 60, 'plugin:dataview'));
		expect(observation.stop()).toEqual([
			{ startMs: 100, endMs: 180, scriptMs: { dromos: 40, obsidian: 0, other: 0, unnamed: 0 }, styleLayoutMs: 0 },
			{ startMs: 300, endMs: 360, scriptMs: { dromos: 0, obsidian: 0, other: 30, unnamed: 0 }, styleLayoutMs: 0 },
		]);
	});

	it('takes the entries still queued when it stops, and disconnects', () => {
		const { win, state } = fakeWindow(['long-animation-frame']);
		const observation = observeLongAnimationFrames(win, 'dromos');
		state.queued.push(entry(10, 70, 'app://obsidian.md/app.js'));
		const frames = observation.stop();
		expect(frames).toHaveLength(1);
		expect(frames[0]?.scriptMs.obsidian).toBe(35);
		expect(state.disconnected).toBe(1);
	});

	it('keeps no URL, path or plugin name in what it returns', () => {
		const { win, deliver } = fakeWindow(['long-animation-frame']);
		const observation = observeLongAnimationFrames(win, 'dromos');
		deliver(entry(0, 90, 'plugin:very-secret-plugin'), entry(100, 90, 'app://x/config/plugins/another/main.js'));
		expect(JSON.stringify(observation.stop())).not.toMatch(/secret|another|plugin|app:/);
	});

	it('stops twice without failing', () => {
		const { win } = fakeWindow(['long-animation-frame']);
		const observation = observeLongAnimationFrames(win, 'dromos');
		observation.stop();
		expect(() => observation.stop()).not.toThrow();
	});
});
