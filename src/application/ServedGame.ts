import { addDays } from '../domain';
import { RANGE_MAX_DAYS, TASKS_MAX_IDS, type Clock, type GameMemory, type GameServer, type RememberedGame, type ServerLedgerRow, type ServerPurse, type ServerState, type ServerTask } from '../ports';

/** How long one answer serves every screen: they all sync at once, each on its own. */
const SHARE_MS = 5_000;

export interface ServedGameDeps {
	readonly server: Pick<GameServer, 'state' | 'ledger' | 'purse' | 'tasks'>;
	readonly memory: GameMemory;
	readonly clock: Clock;
	/** Who the settings say is asking, and where: what is remembered belongs to it. */
	readonly account: () => string;
	/** Milliseconds from any fixed origin. */
	readonly now: () => number;
	/** Sends what waits on this device, so the answer counts it (S13); `null` when nothing does. Never rejects. */
	readonly flush: () => Promise<void> | null;
}

interface AskedState {
	readonly account: string;
	readonly answer: Promise<ServerState>;
	/** `null` while the answer is on its way. */
	sharedUntil: number | null;
}

/**
 * The game as the server tells it (H3 S4, S5): one request for every screen, and the last answer kept on this
 * device. The ledger, the purse and the tasks the notes name are asked on their own, and only when the game has
 * moved since the ones this device has. Its promises reject only with a `GameServerError`, and then what is
 * remembered stays as it was.
 */
export class ServedGame {
	private askedState: AskedState | null = null;
	/** The parts on their way, by what was asked. */
	private readonly asking = new Map<string, Promise<unknown>>();

	constructor(private readonly deps: ServedGameDeps) {}

	/** The last game this device heard of, also in an earlier session; `null` when there is none for this account. */
	last(): RememberedGame | null {
		return this.deps.memory.recall(this.deps.account());
	}

	/** The game now, with what this device had to say told first. Asked once while the answer is on its way, and for a moment after it. */
	state(): Promise<ServerState> {
		const sending = this.deps.flush();
		return sending ? sending.then(() => this.askState()) : this.askState();
	}

	private askState(): Promise<ServerState> {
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
						const { ledger = null, purse = null, linked = null } = memory.recall(owner) ?? {};
						memory.remember(owner, { state, readAt: clock.now(), ledger, purse, linked });
						return state;
					}
					// A later question was answered first: its game is the one to show, not this one from before.
					const later = memory.recall(owner)?.state;
					return later && later.version > state.version ? later : state;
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

	/** The rows of the last year. */
	async ledger(): Promise<readonly ServerLedgerRow[]> {
		const owner = this.deps.account();
		const { version, today } = await this.state();
		const known = this.deps.memory.recall(owner)?.ledger;
		if (known?.version === version) return known.rows;
		return this.once(`ledger ${version} ${owner}`, async () => {
			const rows = await this.deps.server.ledger(yearBefore(today), today);
			this.keep(owner, { ledger: { version, rows } });
			return rows;
		});
	}

	/** The gold of the last year, and every offer bought. */
	async purse(): Promise<ServerPurse> {
		const owner = this.deps.account();
		const { version, today } = await this.state();
		const known = this.deps.memory.recall(owner)?.purse;
		if (known?.version === version) return known;
		return this.once(`purse ${version} ${owner}`, async () => {
			const purse = await this.deps.server.purse(yearBefore(today), today);
			this.keep(owner, { purse: { version, ...purse } });
			return purse;
		});
	}

	/** The task of each id, `null` for one the server does not have. Those in the state cost no request. */
	async tasks(ids: readonly string[]): Promise<ReadonlyMap<string, ServerTask | null>> {
		const owner = this.deps.account();
		const state = await this.state();
		const { version } = state;
		const known = tasksById(state, this.linkedOf(owner, version));
		const missing = [...new Set(ids)].filter((id) => !known.has(id));
		if (missing.length > 0) {
			const found = await this.once(`tasks ${version} ${owner} ${missing.join()}`, async () => {
				const chunks = Array.from({ length: Math.ceil(missing.length / TASKS_MAX_IDS) }, (_, index) => missing.slice(index * TASKS_MAX_IDS, (index + 1) * TASKS_MAX_IDS));
				const tasks = (await Promise.all(chunks.map((chunk) => this.deps.server.tasks(chunk)))).flat();
				const unknown = missing.filter((id) => !tasks.some((task) => task.id === id));
				// Another question may have been answered meanwhile.
				const kept = this.linkedOf(owner, version);
				this.keep(owner, { linked: { version, tasks: [...(kept?.tasks ?? []), ...tasks], unknown: [...(kept?.unknown ?? []), ...unknown] } });
				return tasks;
			});
			for (const id of missing) known.set(id, found.find((task) => task.id === id) ?? null);
		}
		return new Map(ids.map((id) => [id, known.get(id) ?? null]));
	}

	/** The tasks this device last heard of, `null` for one the server did not have then; one never asked for is left out. */
	lastTasks(): ReadonlyMap<string, ServerTask | null> {
		const last = this.last();
		return last === null ? new Map() : tasksById(last.state, last.linked);
	}

	/** Something was written: the next question is asked to the server. */
	changed(): void {
		this.askedState = null;
	}

	private linkedOf(owner: string, version: number): RememberedGame['linked'] {
		const linked = this.deps.memory.recall(owner)?.linked;
		return linked?.version === version ? linked : null;
	}

	private once<T>(question: string, ask: () => Promise<T>): Promise<T> {
		const asking = (this.asking.get(question) as Promise<T> | undefined) ?? ask().finally(() => this.asking.delete(question));
		this.asking.set(question, asking);
		return asking;
	}

	private keep(owner: string, part: Partial<Pick<RememberedGame, 'ledger' | 'purse' | 'linked'>>): void {
		// After a change of account, the answer may be of the new one.
		const game = this.deps.account() === owner ? this.deps.memory.recall(owner) : null;
		if (game) this.deps.memory.remember(owner, { ...game, ...part });
	}
}

function yearBefore(today: string): string {
	return addDays(today, 1 - RANGE_MAX_DAYS);
}

/** The state wins: it is never older than what was asked by id. */
function tasksById(state: ServerState, linked: RememberedGame['linked']): Map<string, ServerTask | null> {
	return new Map<string, ServerTask | null>([
		...(linked?.unknown ?? []).map((id) => [id, null] as const),
		...[...(linked?.tasks ?? []), ...state.tasks, ...state.habits].map((task) => [task.id, task] as const),
	]);
}
