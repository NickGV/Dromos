import { TaskSourceError } from '../../ports';
import type { HttpFunction, HttpMethod, HttpResponse } from '../http/http';

/** Root of Habitica's API v3; request paths are appended to it. */
export const HABITICA_BASE_URL = 'https://habitica.com/api/v3';

/**
 * Value of the `X-Client` header. Habitica's API usage guidelines ask for
 * `<creator's user ID>-<app name>`: the id of the person who made the tool, not of whoever
 * runs it. The id is not a secret; it only tells Habitica whom to contact about this tool.
 */
export const HABITICA_X_CLIENT = '283a330c-db80-446e-abea-d8260ca7978b-dromos';

/** Habitica account credentials, as stored in the plugin settings (S3). */
export interface HabiticaCredentials {
	readonly userId: string;
	readonly apiToken: string;
}

/** Called before every request, so edited settings apply without rebuilding the client. */
export type CredentialsProvider = () => HabiticaCredentials | Promise<HabiticaCredentials>;

/** How long a 2xx answer to a `GET` is reused (perf-improvements S2). */
const SHARE_MS = 5_000;
/** How long requests wait after a 429 that names no usable `Retry-After` (perf-improvements S3). */
const DEFAULT_HOLD_SECONDS = 60;

/** Optional knobs of the client. */
export interface HabiticaClientOptions {
	/** Milliseconds from any fixed origin; injected so the 5 s reuse and the 429 hold are testable. */
	readonly now?: () => number;
}

interface SharedGet {
	readonly response: Promise<HttpResponse>;
	/** `null` while the request is in flight; afterwards, until when a 2xx answer may be reused. */
	reusableUntil: number | null;
}

/**
 * Habitica API v3 client over an injected `HttpFunction` (S4). Unwraps the
 * `{ success, data }` envelope and turns every HTTP failure into a
 * `TaskSourceError` (S5). Error messages never carry credentials (S9). Credentials a header
 * cannot carry fail as `Unauthorized` before any request is sent (issue #9).
 *
 * One client is shared by every Habitica source, which lets it save requests (Habitica allows 30
 * a minute): a `GET` of a path is answered from the one in flight or answered with a 2xx less than 5 s
 * ago, and after a 429 nothing is sent until its `Retry-After` has passed (perf-improvements S2, S3).
 */
export class HabiticaClient {
	private readonly now: () => number;
	private readonly shared = new Map<string, SharedGet>();
	/** When the hold after a 429 ends; `0` when there is none. */
	private heldUntil = 0;
	/** The credentials the kept answers belong to; other credentials empty them. */
	private keptFor = '';

	constructor(
		private readonly http: HttpFunction,
		private readonly credentials: CredentialsProvider,
		options: HabiticaClientOptions = {},
	) {
		this.now = options.now ?? Date.now;
	}

	/** `GET` a path such as `/tasks/user?type=dailys` and resolve with the envelope's `data`. */
	async get(path: string): Promise<unknown> {
		return ownCopy(dataOf(await this.sharedGet(path)));
	}

	/**
	 * `POST` a JSON body and resolve with the envelope's `data` (for example the created task).
	 * Without a body, as scoring a task (`/tasks/:id/score/up`), nothing but the headers is sent.
	 */
	async post(path: string, body?: unknown): Promise<unknown> {
		return dataOf(await this.request('POST', path, body));
	}

	/** `PUT` a JSON body, such as `{ "stats.gp": 40 }` on `/user`, and resolve with the envelope's `data`. */
	async put(path: string, body: unknown): Promise<unknown> {
		return dataOf(await this.request('PUT', path, body));
	}

	/** `DELETE` a path such as `/tasks/<id>` and resolve with the envelope's `data`. */
	async delete(path: string): Promise<unknown> {
		return dataOf(await this.request('DELETE', path));
	}

	/**
	 * Like `get`, but resolves `null` on a 404 so a deleted task is told apart from
	 * a failure. Every other outcome behaves as in `get`.
	 */
	async find(path: string): Promise<unknown> {
		const response = await this.sharedGet(path);
		return response.status === 404 ? null : ownCopy(dataOf(response));
	}

	// The answer is shared, never its data: callers get copies (see `ownCopy`). A failure is dropped at once.
	private async sharedGet(path: string): Promise<HttpResponse> {
		// Settings can change between two requests: an answer for the old account is never reused.
		const { userId, apiToken } = await this.credentials();
		const owner = `${userId}\n${apiToken}`;
		if (owner !== this.keptFor) this.shared.clear();
		this.keptFor = owner;

		const kept = this.shared.get(path);
		if (kept && (kept.reusableUntil === null || this.now() < kept.reusableUntil)) return kept.response;

		const entry: SharedGet = { response: this.request('GET', path), reusableUntil: null };
		this.shared.set(path, entry);
		// A write that emptied the map meanwhile means this answer may be stale: it is not kept.
		const settle = (response: HttpResponse | null): void => {
			if (this.shared.get(path) !== entry) return;
			if (response && response.status >= 200 && response.status < 300) entry.reusableUntil = this.now() + SHARE_MS;
			else this.shared.delete(path);
		};
		entry.response.then(settle, () => settle(null));
		return entry.response;
	}

	private async request(method: HttpMethod, path: string, body?: unknown): Promise<HttpResponse> {
		const writes = method !== 'GET';
		if (writes) this.shared.clear();
		try {
			return await this.send(method, path, body);
		} finally {
			// Also after the write: a read that went out while it was in flight may have seen the old state.
			if (writes) this.shared.clear();
		}
	}

	private async send(method: HttpMethod, path: string, body?: unknown): Promise<HttpResponse> {
		const { userId, apiToken } = await this.credentials();
		// A value a header cannot carry makes the HTTP layer throw, which would read as offline.
		if (!isHeaderSafe(userId) || !isHeaderSafe(apiToken)) {
			throw new TaskSourceError('Unauthorized', null, 'Habitica credentials contain characters that cannot be sent');
		}
		const waitMs = this.heldUntil - this.now();
		if (waitMs > 0) throw new TaskSourceError('RateLimited', Math.max(1, Math.ceil(waitMs / 1000)), 'Habitica rate limit reached');
		let response: HttpResponse;
		try {
			response = await this.http({
				url: `${HABITICA_BASE_URL}${path}`,
				method,
				headers: {
					'x-api-user': userId,
					'x-api-key': apiToken,
					'x-client': HABITICA_X_CLIENT,
					...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
				},
				...(body === undefined ? {} : { body: JSON.stringify(body) }),
			});
		} catch {
			// The original error is dropped on purpose: it may echo request details.
			throw new TaskSourceError('Offline', null, 'Habitica could not be reached');
		}
		if (response.status === 429) this.heldUntil = this.now() + (retryAfterSeconds(response.headers) ?? DEFAULT_HOLD_SECONDS) * 1000;
		return response;
	}
}

// Answers are JSON, so the clone is exact; it keeps one caller from changing what another receives.
function ownCopy(data: unknown): unknown {
	return data === null || typeof data !== 'object' ? data : structuredClone(data);
}

// Visible ASCII only, what Habitica's user IDs and API tokens are made of: no space, line break, accent
// or invisible character. An empty value passes; the use cases report it as not configured first.
function isHeaderSafe(value: string): boolean {
	return !/[^\x21-\x7e]/.test(value);
}

// Maps the status and body to the envelope's data or a typed error (S5).
function dataOf(response: HttpResponse): unknown {
	const { status, json } = response;
	if (status === 401) throw new TaskSourceError('Unauthorized', null, 'Habitica rejected the credentials');
	if (status === 429) {
		throw new TaskSourceError('RateLimited', retryAfterSeconds(response.headers), 'Habitica rate limit reached');
	}
	if (status < 200 || status >= 300) throw new TaskSourceError('Unknown', null, `Habitica answered with status ${status}`);
	if (!isSuccessEnvelope(json)) throw new TaskSourceError('Unknown', null, 'Habitica sent an unexpected response');
	return json.data;
}

function isSuccessEnvelope(body: unknown): body is { success: true; data: unknown } {
	return typeof body === 'object' && body !== null && 'success' in body && body.success === true && 'data' in body;
}

// Retry-After in whole seconds; header names are matched case-insensitively. HTTP-date values read as null.
function retryAfterSeconds(headers: Readonly<Record<string, string>>): number | null {
	const value = Object.entries(headers).find(([name]) => name.toLowerCase() === 'retry-after')?.[1]?.trim();
	if (!value) return null;
	const seconds = Number(value);
	return Number.isFinite(seconds) && seconds >= 0 ? Math.ceil(seconds) : null;
}
