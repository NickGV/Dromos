import type { HttpFunction } from './http';

/** Where `timedHttp` reports each request; the application's `PerfLog` fits, and the HTTP adapter needs no more of it than this. */
export interface RequestRecorder {
	request(entry: { readonly method: string; readonly endpoint: string; readonly status: number | 'failed'; readonly ms: number }): void;
}

const ID = ':id';

/** What comes after these names something of the user, such as a skill, even when it is a plain word. */
const COLLECTIONS = ['tasks', 'skills', 'rewards', 'keys'];

/** Plain words only (`tasks`, `complete`): anything with a digit, dash or other character reads as an id. */
function isWord(text: string): boolean {
	return /^[A-Za-z]{1,20}$/.test(text);
}

/**
 * The URL's path, without its host, safe to show: ids, aliases, names
 * and any segment that is not a plain word nor the version of the contract become `:id`, query parameter names stay, and their values stay only when they are plain words.
 */
export function sanitizeEndpoint(url: string): string {
	let parsed: URL;
	try {
		parsed = new URL(url);
	} catch {
		return '(unparsed)';
	}

	const segments = parsed.pathname.split('/').filter((segment) => segment !== '');
	const safe = segments.map((segment, index) => {
		if (index === 0 && /^v\d$/.test(segment)) return segment;
		if (COLLECTIONS.includes(segments[index - 1] ?? '')) return ID;
		return isWord(segment) ? segment : ID;
	});
	const pairs = parsed.search.slice(1).split('&').filter((pair) => pair !== '');
	const params = pairs.map((pair) => {
		const eq = pair.indexOf('=');
		const name = eq === -1 ? pair : pair.slice(0, eq);
		const value = eq === -1 ? null : pair.slice(eq + 1);
		const safeName = /^[\w.-]{1,32}$/.test(name) ? name : ':param';
		return value === null ? safeName : `${safeName}=${isWord(value) ? value : ID}`;
	});
	return `/${safe.join('/')}${params.length > 0 ? `?${params.join('&')}` : ''}`;
}

/**
 * Records every request `inner` makes in `log`: method, sanitized endpoint, status (`'failed'` when it
 * rejects, and then the error is rethrown unchanged) and duration. It reads only `request.method`,
 * `request.url` and `response.status`, never the headers or the body, which carry the
 * user id and the key of the server (perf-diagnostics S5).
 */
export function timedHttp(inner: HttpFunction, log: RequestRecorder, now: () => number): HttpFunction {
	return async (request) => {
		const started = now();
		const method = request.method;
		const endpoint = sanitizeEndpoint(request.url);
		try {
			const response = await inner(request);
			log.request({ method, endpoint, status: response.status, ms: now() - started });
			return response;
		} catch (error) {
			log.request({ method, endpoint, status: 'failed', ms: now() - started });
			throw error;
		}
	};
}
