import type { DeviceStore, GameMemory, RememberedGame } from '../../ports';
import { listFrom, recordFrom, textFrom, wholeFrom } from './answers';
import { ledgerRowFrom, stateFrom } from './gameAnswers';

const KEY = 'server-game';

/**
 * The last game of the server in this device's own store (H3 S5): one account at a time, the last one that
 * answered. It is read again as an answer of the server is, so what an older version kept is never trusted.
 */
export class DeviceGameMemory implements GameMemory {
	/** What the store holds, already read; `undefined` until it is. */
	private known: { readonly account: string; readonly game: RememberedGame } | null | undefined;

	constructor(private readonly store: DeviceStore) {}

	recall(account: string): RememberedGame | null {
		if (this.known === undefined) this.known = keptFrom(this.store.read(KEY));
		return this.known?.account === account ? this.known.game : null;
	}

	remember(account: string, game: RememberedGame): void {
		this.known = { account, game };
		this.store.write(KEY, { account, readAt: game.readAt.toISOString(), state: game.state, ledger: game.ledger });
	}
}

function keptFrom(value: unknown): { readonly account: string; readonly game: RememberedGame } | null {
	try {
		const kept = recordFrom(value);
		const readAt = new Date(textFrom(kept.readAt));
		if (Number.isNaN(readAt.getTime())) return null;
		return { account: textFrom(kept.account), game: { state: stateFrom(kept.state), readAt, ledger: ledgerFrom(kept.ledger) } };
	} catch {
		return null;
	}
}

/** Without it the state still says most of the game, and the next sync asks for the rows again. */
function ledgerFrom(value: unknown): RememberedGame['ledger'] {
	try {
		const ledger = recordFrom(value);
		return { version: wholeFrom(ledger.version), rows: listFrom(ledger.rows, ledgerRowFrom) };
	} catch {
		return null;
	}
}
