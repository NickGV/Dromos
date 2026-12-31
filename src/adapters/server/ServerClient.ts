import { GameServerError, type GameServerFailure } from '../../ports';
import type { HttpFunction, HttpMethod, HttpResponse } from '../http/http';
import { serverAddress } from './serverAddress';

/** Where the server is and who asks, as typed in the settings (H3 S2). */
export interface ServerConnection {
	readonly address: string;
	readonly userId: string;
	readonly key: string;
}

/**
 * Turns the JSON of an answer into what the caller expects, or throws when it is something else. `version` reads the
 * version of the game the answer was given with, and throws when it does not say it.
 */
export type ReadAnswer<T> = (json: unknown, version: () => number) => T;

/** What a write carries besides its path. */
export interface WriteRequest {
	/** The idempotency key: the same request sent again with the same key changes nothing and gets the same answer. */
	readonly key: string;
	readonly body?: unknown;
}

/** The failure each error type of the contract is. */
const FAILURES: ReadonlyMap<unknown, GameServerFailure> = new Map([
	['unauthorized', 'unauthorized'],
	['forbidden', 'forbidden'],
	['rate_limited', 'rate-limited'],
	['not_found', 'not-found'],
	['conflict', 'conflict'],
	['validation', 'not-valid'],
	['unavailable', 'unavailable'],
	['internal', 'unavailable'],
]);

/**
 * Client of `dromos-api` over an injected `HttpFunction` (H3 S3). Every request reads the settings again,
 * so a change applies at once. A failure is a `GameServerError` that never repeats what the network or the
 * server said, which may echo the key.
 */
export class ServerClient {
	constructor(
		private readonly http: HttpFunction,
		private readonly connection: () => ServerConnection,
	) {}

	/** `GET` a path of the contract, such as `/state`. */
	get<T>(path: string, read: ReadAnswer<T>): Promise<T> {
		return this.request('GET', path, read, {});
	}

	/** Sends a write. A caller that does not know whether it arrived sends it again with the same key. */
	write<T>(method: Exclude<HttpMethod, 'GET'>, path: string, read: ReadAnswer<T>, { key, body }: WriteRequest): Promise<T> {
		return this.request(method, path, read, { 'idempotency-key': key }, body);
	}

	private async request<T>(method: HttpMethod, path: string, read: ReadAnswer<T>, headers: Readonly<Record<string, string>>, body?: unknown): Promise<T> {
		const { address, userId, key } = this.connection();
		const root = serverAddress(address);
		if (root === null) throw new GameServerError('bad-address');
		const [user, secret] = [userId.trim(), key.trim()];
		// A value a header cannot carry makes the HTTP layer throw, which would read as offline.
		if (!isHeaderSafe(user) || !isHeaderSafe(secret)) throw new GameServerError('unauthorized');

		let response: HttpResponse;
		try {
			response = await this.http({
				url: `${root}/v1${path}`,
				method,
				headers: { 'x-api-user': user, 'x-api-key': secret, ...headers, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
				...(body === undefined ? {} : { body: JSON.stringify(body) }),
			});
		} catch {
			throw new GameServerError('offline');
		}
		if (response.status < 200 || response.status >= 300) throw failureOf(response, secret);
		try {
			return read(response.json, () => versionOf(response.headers));
		} catch {
			throw new GameServerError('unexpected');
		}
	}
}

/** Visible ASCII only, what the ids and the keys of the server are made of. */
function isHeaderSafe(value: string): boolean {
	return /^[\x21-\x7e]+$/.test(value);
}

/**
 * The error of the contract when the answer has one. Without it something else answered, such as a gateway
 * or another site at that address: its 404 must never read as a task that was deleted. A text that holds
 * the key is left out.
 */
function failureOf({ status, json, headers }: HttpResponse, secret: string): GameServerError {
	const { type, reason, fields } = errorOf(json);
	const kind = FAILURES.get(type) ?? failureOfStatus(status);
	const isSafe = (text: unknown): text is string => typeof text === 'string' && !text.includes(secret);
	return new GameServerError(kind, {
		retryAfterSeconds: kind === 'rate-limited' ? retryAfterSeconds(headers) : null,
		reason: isSafe(reason) ? reason : null,
		fields: Array.isArray(fields) ? fields.filter(isSafe) : [],
	});
}

function errorOf(json: unknown): Readonly<Record<string, unknown>> {
	const error = typeof json === 'object' && json !== null && 'error' in json ? json.error : null;
	return typeof error === 'object' && error !== null ? (error as Record<string, unknown>) : {};
}

function failureOfStatus(status: number): GameServerFailure {
	if (status === 401) return 'unauthorized';
	if (status === 429) return 'rate-limited';
	return status >= 500 ? 'unavailable' : 'unexpected';
}

/** `Retry-After` in whole seconds; its form with a date reads as `null`. */
function retryAfterSeconds(headers: Readonly<Record<string, string>>): number | null {
	const value = headerOf(headers, 'retry-after');
	const seconds = value ? Number(value) : Number.NaN;
	return Number.isFinite(seconds) && seconds >= 0 ? Math.ceil(seconds) : null;
}

function versionOf(headers: Readonly<Record<string, string>>): number {
	const value = headerOf(headers, 'x-state-version');
	if (value === undefined || !/^\d+$/.test(value)) throw new Error('expected a version');
	return Number(value);
}

/** The value of a header, whatever the case of its name. */
function headerOf(headers: Readonly<Record<string, string>>, name: string): string | undefined {
	return Object.entries(headers).find(([header]) => header.toLowerCase() === name)?.[1]?.trim();
}
