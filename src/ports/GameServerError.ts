/** Every way a request to the game server can fail (H3 S3). */
export const GAME_SERVER_FAILURES = [
	/** The address in the settings is not one the key may be sent to. Nothing was sent. */
	'bad-address',
	'offline',
	'unauthorized',
	/** The key is right and does not have the permission. */
	'forbidden',
	'rate-limited',
	'not-found',
	/** The request was well made and the game does not allow it; `reason` says why. */
	'conflict',
	/** Some field is not valid; `fields` names them. */
	'not-valid',
	/** The server is there and cannot answer now. The same request can be sent again. */
	'unavailable',
	/** What answered is not the server this version knows. */
	'unexpected',
] as const;
export type GameServerFailure = (typeof GAME_SERVER_FAILURES)[number];

export interface GameServerErrorDetails {
	readonly retryAfterSeconds?: number | null;
	readonly reason?: string | null;
	readonly fields?: readonly string[];
}

/**
 * Typed failure of the game server. Callers branch on `kind` and `reason`, never on `message`, which
 * holds only the kind: the text of the server or of the network never reaches it, nor the key (H3 S2).
 */
export class GameServerError extends Error {
	override readonly name = 'GameServerError';
	/** Seconds to wait before trying again, when the server said them; only for `rate-limited`. */
	readonly retryAfterSeconds: number | null;
	readonly reason: string | null;
	readonly fields: readonly string[];

	constructor(
		readonly kind: GameServerFailure,
		{ retryAfterSeconds = null, reason = null, fields = [] }: GameServerErrorDetails = {},
	) {
		super(kind);
		this.retryAfterSeconds = retryAfterSeconds;
		this.reason = reason;
		this.fields = fields;
	}
}
