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
