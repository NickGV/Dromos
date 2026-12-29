import { isCalendarDate } from '../../domain';

/** Small readers of the JSON the server answers with: each one gives the value typed, or throws. */

export function recordFrom(value: unknown): Readonly<Record<string, unknown>> {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('expected an object');
	return value as Record<string, unknown>;
}

export function textFrom(value: unknown): string {
	if (typeof value !== 'string') throw new Error('expected a text');
	return value;
}

export function listFrom<T>(value: unknown, read: (item: unknown) => T): T[] {
	if (!Array.isArray(value)) throw new Error('expected a list');
	return value.map(read);
}

export function numberFrom(value: unknown): number {
	if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('expected a number');
	return value;
}

export function wholeFrom(value: unknown): number {
	if (!Number.isSafeInteger(value)) throw new Error('expected a whole number');
	return value as number;
}

export function flagFrom(value: unknown): boolean {
	if (typeof value !== 'boolean') throw new Error('expected true or false');
	return value;
}

/** A day of the calendar as `YYYY-MM-DD`. */
export function dayFrom(value: unknown): string {
	if (!isCalendarDate(value)) throw new Error('expected a day');
	return value;
}

/** `null` is said, never left out: a field that is missing throws. */
export function nullable<T>(read: (value: unknown) => T): (value: unknown) => T | null {
	return (value) => (value === null ? null : read(value));
}

export function oneOf<T extends string>(values: readonly T[]): (value: unknown) => T {
	return (value) => {
		const known = values.find((candidate) => candidate === value);
		if (known === undefined) throw new Error('expected one of the known values');
		return known;
	};
}

/** One value for each of the names. */
export function recordOf<K extends string, T>(names: readonly K[], read: (value: unknown) => T): (value: unknown) => Record<K, T> {
	return (value) => {
		const fields = recordFrom(value);
		return Object.fromEntries(names.map((name) => [name, read(fields[name])])) as Record<K, T>;
	};
}
