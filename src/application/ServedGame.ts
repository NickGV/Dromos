import { addDays } from '../domain';
import { LEDGER_MAX_DAYS, type Clock, type GameMemory, type GameServer, type RememberedGame, type ServerLedgerRow, type ServerState } from '../ports';

/** How long one answer serves every screen: they all sync at once, each on its own. */
const SHARE_MS = 5_000;

export interface ServedGameDeps {
	readonly server: Pick<GameServer, 'state' | 'ledger'>;
	readonly memory: GameMemory;
	readonly clock: Clock;
	/** Who the settings say is asking, and where: what is remembered belongs to it. */
	readonly account: () => string;
	/** Milliseconds from any fixed origin. */
	readonly now: () => number;
}

interface Asked<T> {
	readonly account: string;
	readonly answer: Promise<T>;
}

interface AskedState extends Asked<ServerState> {
	/** `null` while the answer is on its way. */
	sharedUntil: number | null;
}

/**
 * The game as the server tells it (H3 S4, S5): one request for every screen, and the last answer kept on this
 * device. Its promises reject only with a `GameServerError`, and then the last game stays as it was.
 */
export class ServedGame {
	private askedState: AskedState | null = null;
	private askedLedger: (Asked<readonly ServerLedgerRow[]> & { readonly version: number }) | null = null;

	constructor(private readonly deps: ServedGameDeps) {}

	/** The last game this device heard of, also in an earlier session; `null` when there is none for this account. */
	last(): RememberedGame | null {
		return this.deps.memory.recall(this.deps.account());
	}

	/** The game now. Asked once while the answer is on its way, and for a moment after it. */
	state(): Promise<ServerState> {
		const { account, now, server, memory, clock } = this.deps;
		const owner = account();
		const asked = this.askedState;
		if (asked?.account === owner && (asked.sharedUntil === null || now() < asked.sharedUntil)) return asked.answer;

		const isLatest = (): boolean => this.askedState === asking;
		const asking: AskedState = {
			account: owner,
			sharedUntil: null,
			answer: server.state().then(
				(state) => {
					// One that a change or a later question left old is not what to remember.
					if (isLatest()) {
						asking.sharedUntil = now() + SHARE_MS;
						memory.remember(owner, { state, readAt: clock.now(), ledger: memory.recall(owner)?.ledger ?? null });
					}
					return state;
				},
				(error: unknown) => {
					if (isLatest()) this.askedState = null;
					throw error;
				},
			),
		};
		this.askedState = asking;
		return asking.answer;
	}

	/** The rows of the last year, asked only when the game has changed since the ones this device has. */
	async ledger(): Promise<readonly ServerLedgerRow[]> {
		const { account, server, memory } = this.deps;
		const owner = account();
		const { version, today } = await this.state();
		const known = memory.recall(owner)?.ledger;
		if (known?.version === version) return known.rows;
		if (this.askedLedger?.account === owner && this.askedLedger.version === version) return this.askedLedger.answer;

		const asking = { account: owner, version, answer: server.ledger(addDays(today, 1 - LEDGER_MAX_DAYS), today) };
		this.askedLedger = asking;
		try {
			const rows = await asking.answer;
			const game = memory.recall(owner);
			if (game) memory.remember(owner, { ...game, ledger: { version, rows } });
			return rows;
		} finally {
			if (this.askedLedger === asking) this.askedLedger = null;
		}
	}

	/** Something was written: the next question is asked to the server. */
	changed(): void {
		this.askedState = null;
	}
}
