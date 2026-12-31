import { evaluateUnlock } from '../domain';
import type { CampaignRepository, Clock, GameServer, RulesLoadResult, RulesRepository, ServerRules, ServerState, SkillRepository } from '../ports';
import { detectEvents, levelsOf, type GameEvent } from './gameEvents';
import { projectGame, unlockEvidence, type GameNotes } from './gameProjection';
import type { GameSnapshot, GameState } from './GameState';
import type { ServedGame } from './ServedGame';
import { statusForFailure } from './statusForFailure';
import type { Told, ToldLevels } from './ToldLevels';

export interface SyncGameDeps {
	readonly game: Pick<ServedGame, 'last' | 'state' | 'ledger' | 'purse' | 'changed'>;
	/** Where the unlocks and the rules are told. */
	readonly server: Pick<GameServer, 'putSkill' | 'putRules'>;
	readonly skills: Pick<SkillRepository, 'list'>;
	readonly campaigns: Pick<CampaignRepository, 'listCompleted'>;
	readonly rules: RulesRepository;
	readonly told: Pick<ToldLevels, 'read' | 'write'>;
	readonly clock: Clock;
	/** The copy in the notes: it begins once the game is on the screen, and nothing waits for it. */
	readonly copy: { execute(): Promise<unknown> };
	readonly state: GameState;
	/** True when the address, the user and the key of the server are set. */
	readonly isConfigured: () => boolean;
}

interface Notes extends GameNotes {
	readonly rules: RulesLoadResult;
}

/**
 * How many times one sync tells the server what the notes say: first the skills it does not know, then the ones
 * that turn out to be unlocked once it has counted for them.
 */
const TELLING_ROUNDS = 2;

/**
 * The game sync (H3 S6-S8): the progress comes from the server, and what each skill is and asks from the notes.
 * What this device remembers shows first. The plugin decides the unlocks, because their evidence joins the game
 * with the campaigns, and tells them to the server, and the rules of `Rules.md` too; it writes no note. Never rejects.
 */
export class SyncGame {
	private inFlight: Promise<GameSnapshot> | null = null;

	constructor(private readonly deps: SyncGameDeps) {}

	/**
	 * Runs one sync, or returns the one already running. The state reads `syncing` as soon as this returns.
	 * `onRemembered` runs once the state holds the last game this device knew, before the server answers.
	 */
	execute(onRemembered: () => void = () => undefined): Promise<GameSnapshot> {
		if (this.inFlight === null) {
			this.deps.state.setStatus({ kind: 'syncing' });
			this.inFlight = this.run(onRemembered).finally(() => {
				this.inFlight = null;
			});
		}
		return this.inFlight;
	}

	private async run(onRemembered: () => void): Promise<GameSnapshot> {
		const { game, clock, state, isConfigured } = this.deps;
		const last = game.last();
		// The server is asked while the notes are read, not after (perf S9). When the notes fail its answer is
		// dropped; the empty handler keeps its failure from going unhandled.
		const asking = isConfigured() ? game.state() : null;
		asking?.catch(() => undefined);
		try {
			const notes = await this.readNotes();
			state.restore(last && projectGame(notes, last.state, last.ledger?.rows ?? [], clock.today()), last?.readAt ?? null);
			onRemembered();
			if (asking === null) state.setStatus({ kind: 'not-configured' });
			else await this.play(notes, await asking);
		} catch (error) {
			state.setStatus(statusForFailure(error));
		}
		return state.snapshot();
	}

	/** Tells the server what it lacks and records the game. What fails after the state is known is said once the game is recorded. */
	private async play(notes: Notes, first: ServerState): Promise<void> {
		const { game, clock, state } = this.deps;
		const failures: unknown[] = [];
		const played = await this.tell(notes, first, failures);
		const rows = await game.ledger().catch((error: unknown) => {
			failures.push(error);
			return game.last()?.ledger?.rows ?? [];
		});
		state.recordSuccess(projectGame(notes, played, rows, clock.today()), clock.now());
		void this.deps.copy.execute();
		await this.announce(played);
		if (failures.length > 0) state.setStatus(statusForFailure(failures[0]));
	}

	/** The game after telling the server the rules and the skills that differ from the notes (S7). */
	private async tell(notes: Notes, first: ServerState, failures: unknown[]): Promise<ServerState> {
		const { game } = this.deps;
		let played = first;
		try {
			for (let round = 0; round < TELLING_ROUNDS; round += 1) {
				const news = this.newsFor(notes, played);
				if (news.length === 0) break;
				// Whatever happens in between, what was known before is not the game any more.
				game.changed();
				for (const tell of news) await tell();
				game.changed();
				played = await game.state();
			}
		} catch (error) {
			failures.push(error);
		}
		return played;
	}

	private newsFor({ rules, skills, ...notes }: Notes, state: ServerState): (() => Promise<void>)[] {
		const { server } = this.deps;
		const news: (() => Promise<void>)[] = [];
		// A note that is not there may not have reached this device yet, and one with mistakes would undo the good rules.
		if (rules.found && rules.invalid === null) {
			const { stages: _stages, ...played } = rules.rules;
			if (!isSame(played satisfies ServerRules, state.rules)) news.push(() => server.putRules(played));
		}
		const evidenceOf = unlockEvidence(notes, state);
		for (const { id, stat, requirements } of skills) {
			const known = state.skills.find((skill) => skill.id === id);
			// An unlock is for ever, whatever the evidence says later.
			const unlockedOn = known?.unlockedOn ?? (evaluateUnlock(requirements, evidenceOf(id)).met ? state.today : null);
			if (known?.stat !== stat || known.unlockedOn !== unlockedOn) news.push(() => server.putSkill({ id, stat, unlockedOn }));
		}
		return news;
	}

	/** Says once what has risen since the last time this device said it (S8). On its first game there is nothing to compare with. */
	private async announce(played: ServerState): Promise<void> {
		const { state, told } = this.deps;
		const before = told.read();
		const levels = levelsOf(played);
		told.write(levels);
		if (before === null) return;
		state.addEvents(detectEvents(before, levels, state.snapshot().skills ?? [], played.rules.rankLevels));
		state.announce(await this.bonuses(before, levels.character));
	}

	/** The gold the server paid for the levels reached for the first time. It is only news: without an answer nothing is said. */
	private async bonuses(before: Told, level: number): Promise<GameEvent[]> {
		if (level <= before.highest) return [];
		try {
			const { entries } = await this.deps.game.purse();
			return entries.flatMap((entry): GameEvent[] => (entry.kind === 'bonus' && entry.level !== null && entry.level > before.highest && entry.level <= level ? [{ kind: 'level-bonus', level: entry.level, gold: entry.gold }] : []));
		} catch {
			return [];
		}
	}

	private async readNotes(): Promise<Notes> {
		const { skills, campaigns, rules } = this.deps;
		const [skillLoad, completedCampaigns, rulesLoad] = await Promise.all([skills.list(), campaigns.listCompleted(), rules.load()]);
		return { skills: skillLoad.skills, invalidSkills: skillLoad.invalid, completedCampaigns, rules: rulesLoad, invalidRules: rulesLoad.invalid };
	}
}

/** Whether two values of plain data are the same, whatever the order of their fields. */
function isSame(left: unknown, right: unknown): boolean {
	if (typeof left !== 'object' || typeof right !== 'object' || left === null || right === null) return left === right;
	const [mine, theirs] = [new Map(Object.entries(left)), new Map(Object.entries(right))];
	return mine.size === theirs.size && [...mine].every(([name, value]) => theirs.has(name) && isSame(value, theirs.get(name)));
}
