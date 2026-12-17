import { describe, expect, it } from 'vitest';
import { firstRenderTimer, startWork, timedMarkdownRender } from '../../../src/application/diagnostics/dromosWork';
import type { DromosWork, WorkReporter } from '../../../src/ports';

/** A reporter on a clock the test moves by hand. */
function reporter() {
	const state = { time: 1000, works: [] as DromosWork[] };
	const fake: WorkReporter = { now: () => state.time, work: (entry) => void state.works.push(entry) };
	return { fake, state };
}

describe('startWork (perf S11)', () => {
	it('records the name, the start and how long it took when the end is called', () => {
		const { fake, state } = reporter();
		const end = startWork('markdown render', fake);
		state.time = 1042;
		end();
		expect(state.works).toEqual([{ name: 'markdown render', startMs: 1000, durationMs: 42 }]);
	});

	it('records nothing before the end, and only once however often the end is called', () => {
		const { fake, state } = reporter();
		const end = startWork('markdown render', fake);
		expect(state.works).toEqual([]);
		end();
		state.time = 2000;
		end();
		expect(state.works).toHaveLength(1);
	});

	it('never throws into the view, even when the recorder does', () => {
		const end = startWork('markdown render', {
			now: () => 0,
			work: () => {
				throw new Error('refused');
			},
		});
		expect(() => end()).not.toThrow();
	});
});

describe('firstRenderTimer', () => {
	it('measures from the start of the first render to the end of its layout effects', () => {
		const { fake, state } = reporter();
		const timer = firstRenderTimer(fake);
		timer.begin();
		state.time = 1130;
		timer.end();
		expect(state.works).toEqual([{ name: 'home first render', startMs: 1000, durationMs: 130 }]);
	});

	it('measures only the first render: later renders and a second pass of the same one add nothing', () => {
		const { fake, state } = reporter();
		const timer = firstRenderTimer(fake);
		timer.begin();
		state.time = 1010;
		timer.begin();
		timer.end();
		state.time = 2000;
		timer.begin();
		timer.end();
		expect(state.works).toEqual([{ name: 'home first render', startMs: 1000, durationMs: 10 }]);
	});

	it('records nothing when no render began', () => {
		const { fake, state } = reporter();
		firstRenderTimer(fake).end();
		expect(state.works).toEqual([]);
	});
});

describe('timedMarkdownRender', () => {
	it('records each render Dromos asks for, from the call until the render settles', () => {
		const { fake, state } = reporter();
		let settle = (): void => undefined;
		const calls: string[] = [];
		const render = timedMarkdownRender((host: string, markdown: string, sourcePath: string, settled?: () => void) => {
			calls.push(`${host}|${markdown}|${sourcePath}`);
			settle = settled ?? settle;
			return () => calls.push('removed');
		}, fake);
		const remove = render('host', '# Letter', 'Dromos/Briefing.md');
		state.time = 1250;
		settle();
		expect(state.works).toEqual([{ name: 'markdown render', startMs: 1000, durationMs: 250 }]);
		remove();
		expect(calls).toEqual(['host|# Letter|Dromos/Briefing.md', 'removed']);
	});

	it('hands the cleanup back unchanged and records one measure per call', () => {
		const { fake, state } = reporter();
		const render = timedMarkdownRender((_host: string, _markdown: string, _path: string, settled?: () => void) => {
			settled?.();
			return () => undefined;
		}, fake);
		render('a', 'x', 'p');
		render('b', 'y', 'p');
		expect(state.works.map((work) => work.name)).toEqual(['markdown render', 'markdown render']);
	});
});
