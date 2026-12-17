import { describe, expect, it } from 'vitest';
import { startClockTick } from '../../../src/ui/containers/clockTick';

/** A clock that runs only when told: intervals are kept, never fired by time. */
function fakeTimers() {
	const live = new Map<number, () => void>();
	let next = 1;
	return {
		live,
		timers: {
			setInterval: (handler: () => void): number => {
				live.set(next, handler);
				return next++;
			},
			clearInterval: (id: number): void => void live.delete(id),
		},
		fire: (): void => live.forEach((handler) => handler()),
	};
}

/** The IntersectionObserver of the tests: the view's visibility is whatever `show` and `hide` say. */
function fakeSight() {
	const callbacks: ((entries: { isIntersecting: boolean }[]) => void)[] = [];
	let disconnected = 0;
	class Observer {
		constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
			callbacks.push(callback);
		}
		observe(): void {}
		disconnect(): void {
			disconnected += 1;
		}
	}
	return {
		Observer: Observer as never,
		show: (): void => callbacks.forEach((callback) => callback([{ isIntersecting: true }])),
		hide: (): void => callbacks.forEach((callback) => callback([{ isIntersecting: false }])),
		disconnected: (): number => disconnected,
	};
}

const view = {} as Element;

describe('startClockTick (perf S5)', () => {
	it('ticks every period while the view is shown, as it always did', () => {
		const clock = fakeTimers();
		let ticks = 0;

		startClockTick({ target: view, tick: () => (ticks += 1), timers: clock.timers, Observer: fakeSight().Observer });
		clock.fire();
		clock.fire();

		expect(ticks).toBe(2);
		expect(clock.live.size).toBe(1);
	});

	it('stops the interval while the view is not visible, and ticks at once when it shows again', () => {
		const clock = fakeTimers();
		const sight = fakeSight();
		let ticks = 0;
		startClockTick({ target: view, tick: () => (ticks += 1), timers: clock.timers, Observer: sight.Observer });

		sight.hide();
		expect(clock.live.size).toBe(0);
		clock.fire();
		expect(ticks).toBe(0);

		sight.show();
		expect(ticks).toBe(1);
		expect(clock.live.size).toBe(1);
		clock.fire();
		expect(ticks).toBe(2);
	});

	it('does not tick or start a second interval when the view reports it is still shown', () => {
		const clock = fakeTimers();
		const sight = fakeSight();
		let ticks = 0;
		startClockTick({ target: view, tick: () => (ticks += 1), timers: clock.timers, Observer: sight.Observer });

		sight.show();
		sight.show();

		expect(ticks).toBe(0);
		expect(clock.live.size).toBe(1);
	});

	it('stops watching and clears the interval when it is stopped, shown or hidden', () => {
		const shown = fakeTimers();
		const shownSight = fakeSight();
		startClockTick({ target: view, tick: () => undefined, timers: shown.timers, Observer: shownSight.Observer })();
		expect(shown.live.size).toBe(0);
		expect(shownSight.disconnected()).toBe(1);

		const hidden = fakeTimers();
		const hiddenSight = fakeSight();
		const stop = startClockTick({ target: view, tick: () => undefined, timers: hidden.timers, Observer: hiddenSight.Observer });
		hiddenSight.hide();
		stop();
		expect(hidden.live.size).toBe(0);
	});

	it('keeps ticking where nothing can tell whether the view is shown (no IntersectionObserver)', () => {
		const clock = fakeTimers();
		let ticks = 0;

		startClockTick({ target: view, tick: () => (ticks += 1), timers: clock.timers, Observer: undefined });
		clock.fire();

		expect(ticks).toBe(1);
	});
});
