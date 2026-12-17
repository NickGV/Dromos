import { describe, expect, it } from 'vitest';
import { PerfLog } from '../../../src/application/diagnostics/PerfLog';
import { timedMethod } from '../../../src/application/diagnostics/timedMethod';
import { FixedClock } from '../../fakes/FixedClock';
import { InMemoryDeviceStore } from '../../fakes/InMemoryDeviceStore';

class Counter {
	inFlight = 0;
	calls: unknown[][] = [];
	failWith: Error | null = null;

	async execute(...args: unknown[]): Promise<string> {
		this.inFlight += 1;
		this.calls.push(args);
		await Promise.resolve();
		if (this.failWith) throw this.failWith;
		return 'done';
	}

	other(): number {
		return this.inFlight * 10;
	}

	get double(): number {
		return this.inFlight * 2;
	}
}

function setup() {
	let tick = 100;
	const now = () => {
		tick += 25;
		return tick;
	};
	const log = new PerfLog({ now, clock: new FixedClock(new Date('2026-12-16T10:00:00.000Z'), '2026-12-16'), store: new InMemoryDeviceStore() });
	const target = new Counter();
	return { log, now, target, timed: timedMethod(target, 'execute', 'syncThing', log, now) };
}

describe('timedMethod', () => {
	it('records an ok span with the elapsed time and returns the original result', async () => {
		const { timed, log } = setup();
		await expect(timed.execute('a', 2)).resolves.toBe('done');
		const [span] = log.snapshot().spans;
		expect(span).toMatchObject({ name: 'syncThing', ms: 25, ok: true });
	});

	it('forwards the arguments unchanged', async () => {
		const { timed, target } = setup();
		await timed.execute('a', 2);
		expect(target.calls).toEqual([['a', 2]]);
	});

	it('records a failed span and rethrows the same error', async () => {
		const { timed, target, log } = setup();
		const boom = new Error('boom');
		target.failWith = boom;
		await expect(timed.execute()).rejects.toBe(boom);
		expect(log.snapshot().spans).toMatchObject([{ name: 'syncThing', ok: false }]);
	});

	it('records a synchronous throw as failed and rethrows it', () => {
		const { log, now } = setup();
		const boom = new Error('sync');
		const thrower = {
			run(): never {
				throw boom;
			},
		};
		const timed = timedMethod(thrower, 'run', 'throws', log, now);
		expect(() => timed.run()).toThrow(boom);
		expect(log.snapshot().spans).toMatchObject([{ name: 'throws', ok: false }]);
	});

	it('keeps `this` the original instance: state written by the method lands on the target', async () => {
		const { timed, target } = setup();
		await timed.execute();
		expect(target.inFlight).toBe(1);
		expect(Object.keys(timed)).toEqual(Object.keys(target));
	});

	it('forwards other methods, getters and fields to the original', async () => {
		const { timed, target } = setup();
		target.inFlight = 4;
		expect(timed.other()).toBe(40);
		expect(timed.double).toBe(8);
		expect(timed.inFlight).toBe(4);
		timed.inFlight = 7;
		expect(target.inFlight).toBe(7);
	});

	it('does not record spans for the methods it does not time', () => {
		const { timed, log } = setup();
		timed.other();
		expect(log.snapshot().spans).toEqual([]);
	});

	it('stays an instance of the original class', () => {
		const { timed } = setup();
		expect(timed instanceof Counter).toBe(true);
	});
});
