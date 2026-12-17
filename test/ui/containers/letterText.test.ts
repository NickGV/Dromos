import { describe, expect, it } from 'vitest';
import { LETTER_IDLE_AFTER_MS, LETTER_IDLE_TIMEOUT_MS, scheduleLetterText, windowScheduler, type LetterScheduler } from '../../../src/ui/containers/letterText';
import { letterTextShown } from '../../../src/ui/containers/briefingLetter';

/** A scheduler the test runs by hand: what is pending, and what it was asked for. */
function fakeScheduler() {
	const pending = new Map<number, { readonly kind: 'after' | 'idle'; readonly ms: number; readonly run: () => void }>();
	let next = 0;
	const scheduler: LetterScheduler = {
		after: (ms, run) => {
			const id = (next += 1);
			pending.set(id, { kind: 'after', ms, run });
			return () => void pending.delete(id);
		},
		idle: (timeoutMs, run) => {
			const id = (next += 1);
			pending.set(id, { kind: 'idle', ms: timeoutMs, run });
			return () => void pending.delete(id);
		},
	};
	/** Runs what is pending of `kind`, as the browser would at that moment. */
	const fire = (kind: 'after' | 'idle'): void => {
		for (const [id, entry] of [...pending]) {
			if (entry.kind !== kind) continue;
			pending.delete(id);
			entry.run();
		}
	};
	return { scheduler, pending, fire };
}

describe('scheduleLetterText (perf S10)', () => {
	it('draws nothing while the view has been open less than 3 s', () => {
		const { scheduler, pending } = fakeScheduler();
		let shown = 0;
		scheduleLetterText(scheduler, () => (shown += 1));
		expect(shown).toBe(0);
		expect([...pending.values()].map((entry) => [entry.kind, entry.ms])).toEqual([['after', 3000]]);
		expect(LETTER_IDLE_AFTER_MS).toBe(3000);
	});

	it('waits for the idle moment after the 3 s, asking for it with a timeout of about 2 s', () => {
		const { scheduler, pending, fire } = fakeScheduler();
		let shown = 0;
		scheduleLetterText(scheduler, () => (shown += 1));
		fire('after');
		expect(shown).toBe(0);
		expect([...pending.values()].map((entry) => [entry.kind, entry.ms])).toEqual([['idle', 2000]]);
		expect(LETTER_IDLE_TIMEOUT_MS).toBe(2000);
	});

	it('draws the text once the browser is idle', () => {
		const { scheduler, fire } = fakeScheduler();
		let shown = 0;
		scheduleLetterText(scheduler, () => (shown += 1));
		fire('after');
		fire('idle');
		expect(shown).toBe(1);
	});

	it('runs nothing after the view is left, before the 3 s or before the idle moment', () => {
		for (const stage of ['before', 'between'] as const) {
			const { scheduler, pending, fire } = fakeScheduler();
			let shown = 0;
			const cancel = scheduleLetterText(scheduler, () => (shown += 1));
			if (stage === 'between') fire('after');
			cancel();
			expect(pending.size).toBe(0);
			fire('after');
			fire('idle');
			expect(shown).toBe(0);
		}
	});

	it('cancels safely twice', () => {
		const { scheduler } = fakeScheduler();
		const cancel = scheduleLetterText(scheduler, () => undefined);
		cancel();
		expect(() => cancel()).not.toThrow();
	});
});

describe('the letter text with its first unroll and later toggles', () => {
	it('is not drawn while folded and before the idle moment', () => {
		expect(letterTextShown(false, false)).toBe(false);
	});

	it('is drawn at once at the first unroll, before the idle moment', () => {
		expect(letterTextShown(false, true)).toBe(true);
	});

	it('stays drawn, with nothing new to render, on every later fold and unroll', () => {
		let shown = letterTextShown(false, true);
		for (const open of [false, true, false, true]) {
			const before = shown;
			shown = letterTextShown(shown, open);
			expect(shown).toBe(before);
		}
	});
});

describe('windowScheduler', () => {
	/** A window with a timer and, when asked, an idle callback, recording what it was given. */
	function fakeWindow(withIdle: boolean) {
		const calls: string[] = [];
		const win = {
			setTimeout: (_run: () => void, ms: number) => {
				calls.push(`timeout ${ms}`);
				return 7;
			},
			clearTimeout: (id: number) => void calls.push(`clearTimeout ${id}`),
			...(withIdle
				? {
						requestIdleCallback: (_run: () => void, options?: { timeout?: number }) => {
							calls.push(`idle ${options?.timeout}`);
							return 9;
						},
						cancelIdleCallback: (id: number) => void calls.push(`cancelIdle ${id}`),
					}
				: {}),
		};
		return { win: win as unknown as Window, calls };
	}

	it('asks the window for an idle callback with the timeout, and cancels that one', () => {
		const { win, calls } = fakeWindow(true);
		windowScheduler(win).idle(2000, () => undefined)();
		expect(calls).toEqual(['idle 2000', 'cancelIdle 9']);
	});

	it('falls back to the window\'s timer where there is no idle callback', () => {
		const { win, calls } = fakeWindow(false);
		windowScheduler(win).idle(2000, () => undefined)();
		expect(calls).toEqual(['timeout 2000', 'clearTimeout 7']);
	});

	it('waits with the window\'s timer', () => {
		const { win, calls } = fakeWindow(true);
		windowScheduler(win).after(3000, () => undefined)();
		expect(calls).toEqual(['timeout 3000', 'clearTimeout 7']);
	});
});
