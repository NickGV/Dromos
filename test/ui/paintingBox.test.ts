import { describe, expect, it, vi } from 'vitest';
import { watchBox, type BoxObserver } from '../../src/ui/atoms/paintingBox';

/** An element of `size` CSS pixels in a window of `ratio`, that can be resized. */
const element = (size: { width: number; height: number }, ratio = 2) => {
	const current = { ...size };
	const target = { getBoundingClientRect: () => ({ width: current.width, height: current.height }), ownerDocument: { defaultView: { devicePixelRatio: ratio } } } as unknown as Element;
	return { target, resize: (next: { width: number; height: number }) => Object.assign(current, next) };
};

/** A ResizeObserver that records what it watches and reports when told. */
const fakeObserver = () => {
	const watched: Element[] = [];
	const disconnect = vi.fn();
	let report: () => void = () => undefined;
	const Observer: BoxObserver = class {
		constructor(callback: ResizeObserverCallback) {
			report = () => callback([], this as unknown as ResizeObserver);
		}
		observe(target: Element) {
			watched.push(target);
		}
		disconnect() {
			disconnect();
		}
	};
	return { Observer, watched, disconnect, report: () => report() };
};

describe('watchBox: a scene\'s painting box, measured (perf S6)', () => {
	it('reports the box at once, in CSS pixels with the window\'s pixel ratio', () => {
		const { target } = element({ width: 384, height: 200 }, 2.81);
		const onBox = vi.fn();

		watchBox(target, onBox, fakeObserver().Observer);

		expect(onBox).toHaveBeenCalledTimes(1);
		expect(onBox).toHaveBeenCalledWith({ width: 384, height: 200, ratio: 2.81 });
	});

	it('reports the box again whenever the observer says it changed', () => {
		const { target, resize } = element({ width: 384, height: 200 });
		const fake = fakeObserver();
		const onBox = vi.fn();

		watchBox(target, onBox, fake.Observer);
		resize({ width: 1200, height: 300 });
		fake.report();

		expect(fake.watched).toEqual([target]);
		expect(onBox).toHaveBeenLastCalledWith({ width: 1200, height: 300, ratio: 2 });
	});

	it('stops watching when told to', () => {
		const { target } = element({ width: 10, height: 10 });
		const fake = fakeObserver();

		watchBox(target, vi.fn(), fake.Observer)();

		expect(fake.disconnect).toHaveBeenCalledTimes(1);
	});

	it('reports the first box and watches nothing where there is no observer, as in the tests', () => {
		const { target } = element({ width: 500, height: 100 }, 1);
		const onBox = vi.fn();

		expect(() => watchBox(target, onBox, undefined)()).not.toThrow();
		expect(onBox).toHaveBeenCalledWith({ width: 500, height: 100, ratio: 1 });
	});

	it('takes a window without a ratio as 1', () => {
		const target = { getBoundingClientRect: () => ({ width: 10, height: 10 }), ownerDocument: {} } as unknown as Element;
		const onBox = vi.fn();

		watchBox(target, onBox, undefined);

		expect(onBox).toHaveBeenCalledWith({ width: 10, height: 10, ratio: 1 });
	});
});
