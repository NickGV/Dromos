import type { DeviceStore, GameMemory, RememberedGame } from '../../ports';
import { listFrom, recordFrom, textFrom, wholeFrom } from './answers';
import { ledgerFrom, purseFrom, stateFrom, tasksFrom } from './gameAnswers';

const KEYS = { state: 'server-state', ledger: 'server-ledger', purse: 'server-purse', linked: 'server-tasks' } as const;

type Kept = Readonly<Record<string, unknown>>;

/**
 * The last game of the server in this device's own store (H3 S5): one account at a time, the last one that
 * answered. Each part has its own key, so a sync writes only what changed. What the store holds is read as an
 * answer of the server is, so what an older version kept is never trusted.
 */
export class DeviceGameMemory implements GameMemory {
	/** What the store holds, already read; `undefined` until it is. */
	private known: { readonly account: string; readonly game: RememberedGame } | null | undefined;

	constructor(private readonly store: DeviceStore) {}

	recall(account: string): RememberedGame | null {
		if (this.known === undefined) this.known = this.kept();
		return this.known?.account === account ? this.known.game : null;
	}

	remember(account: string, game: RememberedGame): void {
		const before = this.recall(account);
		this.known = { account, game };
		if (game.state !== before?.state || game.readAt !== before.readAt) this.store.write(KEYS.state, { account, readAt: game.readAt.toISOString(), state: game.state });
		for (const part of ['ledger', 'purse', 'linked'] as const) {
			// Those of another account are written over, or cleared, with the first state of this one.
			if (before === null || game[part] !== before[part]) this.store.write(KEYS[part], game[part] === null ? null : { account, ...game[part] });
		}
	}

	private kept(): { readonly account: string; readonly game: RememberedGame } | null {
		return readable(() => {
			const kept = recordFrom(this.store.read(KEYS.state));
			const account = textFrom(kept.account);
			const readAt = new Date(textFrom(kept.readAt));
			if (Number.isNaN(readAt.getTime())) return null;
			// Without a part the state still says most of the game, and the next sync asks for it again.
			const part = <T>(name: keyof typeof KEYS, read: (kept: Kept) => T): (T & { version: number }) | null =>
				readable(() => {
					const own = recordFrom(this.store.read(KEYS[name]));
					return own.account === account ? { version: wholeFrom(own.version), ...read(own) } : null;
				});
			return {
				account,
				game: {
					state: stateFrom(kept.state),
					readAt,
					ledger: part('ledger', (own) => ({ rows: ledgerFrom(own) })),
					purse: part('purse', purseFrom),
					linked: part('linked', (own) => ({ tasks: tasksFrom(own), unknown: listFrom(own.unknown, textFrom) })),
				},
			};
		});
	}
}

function readable<T>(read: () => T | null): T | null {
	try {
		return read();
	} catch {
		return null;
	}
}
