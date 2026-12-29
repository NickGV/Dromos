import {
	byHighestSkill,
	countedEvidence,
	daysSince,
	DEFAULT_RULES,
	LATER_STAGE_IDS,
	LevelCurve,
	stageFor,
	stageProgress,
	type LaterStageId,
	type MeasuredSkill,
	type StageEvidence,
	type StageId,
	type StageRequirementProgress,
} from '../domain';
import type { BookRepository, CampaignRepository, Clock, RulesRepository, ServerCharacter, SkillRepository } from '../ports';
import type { ServedGame } from './ServedGame';

export interface LoadAvatarDeps {
	readonly game: Pick<ServedGame, 'last'>;
	/** The skills there are; what was earned of each is in the game. */
	readonly skills: Pick<SkillRepository, 'list'>;
	/** The finished campaigns, the same ones a skill's `campaigns` requirement counts. */
	readonly campaigns: Pick<CampaignRepository, 'listCompleted'>;
	readonly books: Pick<BookRepository, 'list'>;
	/** What each stage asks; the rest of the rules are the ones the game plays by. */
	readonly rules: RulesRepository;
	readonly clock: Pick<Clock, 'today'>;
}

/** What the figure is drawn from: the stage reached, and the earned skills, highest first. */
export interface AvatarStanding {
	readonly stage: StageId;
	readonly skills: readonly MeasuredSkill[];
}

/** One stage after the first, with what it asks against the vault (stage-card S1). */
export interface StageStep {
	readonly stage: LaterStageId;
	/** Each part the stage asks, as `stageFor` checks it. */
	readonly requirements: readonly StageRequirementProgress[];
	/** The XP the character still needs to reach the level the stage asks; 0 once it is reached. */
	readonly xpLeft: number;
}

/** What the stage card shows (stage-card S1): the stage reached and the whole road, from the read that drew the figure. */
export interface StageStanding {
	readonly stage: StageId;
	/** The evidence as the stage rules count it: what "Lo que cuenta hoy" lists. */
	readonly evidence: StageEvidence;
	/** Every stage after the first, in order. */
	readonly steps: readonly StageStep[];
	/** The character's total XP, which the level's bar measures. */
	readonly totalXp: number;
	/** The day the game started, as `YYYY-MM-DD`; `null` before anything was done. */
	readonly gameStart: string | null;
}

/** The figure and the stage card from one read, so they never disagree. */
export interface AvatarReading {
	readonly avatar: AvatarStanding;
	/** `null` while this device has not heard of the game: there is no character to show the road of. */
	readonly stages: StageStanding | null;
}

/** How many levels past the current one the XP still needed is counted; a stage asking more is out of reach anyway. */
const MAX_LEVELS_COUNTED = 10_000;

/**
 * The character's stage and earned skills (M11 S1), for the plaque's portrait and the road's walker
 * on every screen. It asks the server nothing: the level, the first day and the skills are those of the last
 * game this device knows (H3 S5), and the finished campaigns and books come from the notes. Each read answers
 * for itself, so one that fails counts as no evidence and takes nothing else down; it never rejects.
 */
export class LoadAvatar {
	constructor(private readonly deps: LoadAvatarDeps) {}

	async execute(): Promise<AvatarStanding> {
		return (await this.read()).avatar;
	}

	/**
	 * The figure, as `execute` gives it, and the stage card from the same read (stage-card S1): the
	 * evidence as the rules count it, what each stage asks against it, and the XP still needed for
	 * the level each stage asks, by the character curve that plays.
	 */
	async read(): Promise<AvatarReading> {
		const { game, skills, campaigns, books, rules, clock } = this.deps;
		const [skillList, finishedCampaigns, library, { stages }] = await Promise.all([
			orNothing(async () => (await skills.list()).skills, []),
			orNothing(() => campaigns.listCompleted(), []),
			orNothing(() => books.list(), []),
			orNothing(async () => (await rules.load()).rules, DEFAULT_RULES),
		]);
		const played = game.last()?.state;
		if (!played) return { avatar: { stage: stageFor(null, stages), skills: [] }, stages: null };

		const { character } = played;
		const earned = played.skills.filter(({ id, unlockedOn }) => unlockedOn !== null && skillList.some((skill) => skill.id === id));
		const evidence: StageEvidence = {
			level: character.level,
			days: character.startedOn === null ? 0 : daysSince(character.startedOn, clock.today()),
			earned,
			totalSkills: skillList.length,
			campaigns: finishedCampaigns.length,
			// "Terminar" writes `status: completed`; the reflection decides the seal, not whether the book was read.
			books: library.filter((book) => book.status === 'completed').length,
		};
		const stage = stageFor(evidence, stages);
		const counted = countedEvidence(evidence);
		const curve = new LevelCurve(played.rules.characterCurve);
		const steps = LATER_STAGE_IDS.map((id) => ({ stage: id, requirements: stageProgress(counted, stages[id]), xpLeft: xpLeft(character, stages[id].level, curve) }));
		return {
			avatar: { stage, skills: earned.map(({ id, level, xp }) => ({ id, level, xp })).sort(byHighestSkill) },
			stages: { stage, evidence: counted, steps, totalXp: character.xp, gameStart: character.startedOn },
		};
	}
}

/**
 * The XP still needed to reach `level`: what is left of the current level, as the
 * plaque's "Level 3 in 248 XP" does, then each level after it by the curve, up to `MAX_LEVELS_COUNTED` of them.
 */
function xpLeft(character: Pick<ServerCharacter, 'level' | 'xpIntoLevel' | 'xpToNext'>, level: number, curve: LevelCurve): number {
	if (character.level >= level) return 0;
	let left = Math.max(0, character.xpToNext - character.xpIntoLevel);
	const last = Math.min(level, character.level + MAX_LEVELS_COUNTED);
	for (let next = character.level + 1; next < last; next += 1) left += curve.xpToNext(next);
	return left;
}

/** What `read` resolves, or `fallback` when it rejects: an unreadable note is no evidence. */
async function orNothing<T>(read: () => Promise<T>, fallback: T): Promise<T> {
	try {
		return await read();
	} catch {
		return fallback;
	}
}
