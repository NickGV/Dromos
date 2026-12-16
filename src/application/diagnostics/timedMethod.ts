import type { PerfLog } from './PerfLog';

type AnyFunction = (...args: unknown[]) => unknown;

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
	return typeof value === 'object' && value !== null && typeof (value as { then?: unknown }).then === 'function';
}

/**
 * Wraps one method of `target` so each call records a span in `log` (`ok` false when it throws or
 * rejects) and returns, or throws, exactly what the original does.
 *
 * Everything else is forwarded to the original instance, and every function is bound to it: `this`
 * is always `target`, so a use case keeps its state (such as `inFlight`) on itself and the proxy
 * never holds any. `target` itself is left untouched.
 */
export function timedMethod<T extends object, K extends keyof T>(target: T, method: K, name: string, log: PerfLog, now: () => number): T {
	const original = target[method];
	if (typeof original !== 'function') return target;
	const run = original as unknown as AnyFunction;

	const timed: AnyFunction = (...args) => {
		const started = now();
		const record = (ok: boolean): void => log.span(name, now() - started, ok);
		let result: unknown;
		try {
			result = run.apply(target, args);
		} catch (error) {
			record(false);
			throw error;
		}
		if (!isPromiseLike(result)) {
			record(true);
			return result;
		}
		return Promise.resolve(result).then(
			(value) => {
				record(true);
				return value;
			},
			(error: unknown) => {
				record(false);
				throw error;
			},
		);
	};

	return new Proxy(target, {
		get(_proxied, property) {
			if (property === method) return timed;
			const value: unknown = Reflect.get(target, property, target);
			return typeof value === 'function' ? (value as AnyFunction).bind(target) : value;
		},
		set(_proxied, property, value) {
			return Reflect.set(target, property, value, target);
		},
	});
}
