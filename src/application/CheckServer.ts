import { GameServerError, type GameServer, type GameServerFailure, type ServerKey } from '../ports';

/** What checking the connection found. */
export type ServerCheck =
	| { readonly kind: 'not-configured' }
	| { readonly kind: 'connected'; readonly key: ServerKey }
	| { readonly kind: 'failed'; readonly failure: GameServerFailure; readonly retryAfterSeconds: number | null };

export interface CheckServerDeps {
	readonly server: Pick<GameServer, 'whoAmI'>;
	/** Whether the settings hold an address, a user id and a key. */
	readonly isConfigured: () => boolean;
}

/** Asks the server whose key the settings hold, and changes nothing (H3 S2). Never rejects. */
export class CheckServer {
	constructor(private readonly deps: CheckServerDeps) {}

	async execute(): Promise<ServerCheck> {
		if (!this.deps.isConfigured()) return { kind: 'not-configured' };
		try {
			return { kind: 'connected', key: await this.deps.server.whoAmI() };
		} catch (error) {
			if (error instanceof GameServerError) return { kind: 'failed', failure: error.kind, retryAfterSeconds: error.retryAfterSeconds };
			return { kind: 'failed', failure: 'unexpected', retryAfterSeconds: null };
		}
	}
}
