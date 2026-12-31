import {
	completedCampaignCount,
	evaluateUnlock,
	longestStreakBySkill,
	rankOf,
	recentDeeds,
	recentRowsBySkill,
	weeklyHistory,
	type Campaign,
	type Deed,
	type LedgerRow,
	type Skill,
	type UnlockEvidence,
} from '../domain';
import type { InvalidRules, InvalidSkillNote, ServerLedgerRow, ServerSkill, ServerState } from '../ports';
import type { DeedEntry, GameResult, QuestPrice, SkillEntry } from './GameState';

/** How many deeds the chronicle of the home screen lists (game-ui S18). */
const CHRONICLE_DEEDS = 5;

/** How many ledger rows each skill keeps for its recent entries (game-ui S9). */
const RECENT_ENTRIES = 5;

/** What the notes say of the game: what each skill is and asks, and the campaigns behind it. */
export interface GameNotes {
	readonly skills: readonly Skill[];
	readonly invalidSkills: readonly InvalidSkillNote[];
	readonly completedCampaigns: readonly Campaign[];
	readonly invalidRules: InvalidRules | null;
}

/** The game as the screens show it (H3 S6): the progress of the server on the skills the notes describe. */
export function projectGame(notes: GameNotes, state: ServerState, ledger: readonly ServerLedgerRow[], today: string): GameResult {
	const { character } = state;
	const rows = ledger.map(ledgerRow);
	const names = new Map(notes.skills.map((skill) => [skill.id, skill.name]));
	const deedEntry = ({ date, task, xp, source, skills }: Deed): DeedEntry => ({ date, task, xp, source, skills: skills.map((id) => ({ id, name: names.get(id) ?? id })) });
	return {
		version: state.version,
		character: { level: character.level, totalXp: character.xp, xpIntoLevel: character.xpIntoLevel, xpToNext: character.xpToNext },
		skills: skillEntries(notes, state, rows),
		invalidSkills: notes.invalidSkills,
		invalidRules: notes.invalidRules,
		questPrices: questPrices(state, names),
		completedQuests: character.completions,
		deeds: recentDeeds(rows, CHRONICLE_DEEDS).map(deedEntry),
		history: weeklyHistory(rows, notes.skills, today).map((week) => ({ ...week, deeds: week.deeds.map(deedEntry) })),
	};
}

/** What the game has done for the unlock of a skill (H3 S7): the server counts the to-dos and the streaks, the notes the campaigns. */
export function unlockEvidence({ completedCampaigns }: Pick<GameNotes, 'completedCampaigns'>, state: ServerState): (skillId: string) => UnlockEvidence {
	const streaks = longestStreakBySkill(state.tasks.filter((task) => task.kind === 'daily'));
	const todosDone = new Map(state.skills.map((skill) => [skill.id, skill.todosDone]));
	return (id) => ({ quests: todosDone.get(id) ?? 0, campaigns: completedCampaignCount(completedCampaigns, id), habitStreak: streaks.get(id) ?? 0 });
}

function skillEntries(notes: GameNotes, state: ServerState, rows: readonly LedgerRow[]): SkillEntry[] {
	const evidenceOf = unlockEvidence(notes, state);
	const recent = recentRowsBySkill(rows, RECENT_ENTRIES);
	const served = new Map(state.skills.map((skill) => [skill.id, skill]));
	return notes.skills.map((note) => {
		const { unlockedOn, xp, level, xpIntoLevel, xpToNext, rankIndex } = served.get(note.id) ?? LOCKED;
		const skill = { ...note, unlocked: unlockedOn !== null, unlockedOn };
		return {
			skill,
			xp,
			standing: { level, xpIntoLevel, xpToNext, rankIndex },
			rank: rankOf(skill, rankIndex),
			requirements: evaluateUnlock(skill.requirements, evidenceOf(skill.id)).items,
			recent: (recent.get(skill.id) ?? []).map(({ date, task, xp: rowXp, source }) => ({ date, task, xp: rowXp, source })),
		};
	});
}

/** A skill the server has not been told of yet. */
const LOCKED: Omit<ServerSkill, 'id' | 'stat' | 'todosDone'> = { unlockedOn: null, xp: 0, level: 0, xpIntoLevel: 0, xpToNext: null, rankIndex: null };

/** What completing each task pays by the rules of the server. */
function questPrices({ tasks, rules }: ServerState, names: ReadonlyMap<string, string>): Map<string, QuestPrice> {
	return new Map(
		tasks.map(({ id, kind, difficulty, skills }) => [id, { xp: rules.xp[kind][difficulty], skills: skills.map((skill) => ({ id: skill, name: names.get(skill) ?? skill })) }]),
	);
}

export function ledgerRow({ day, taskId, title, kind, skill, xp, source, n }: ServerLedgerRow): LedgerRow {
	return { date: day, habiticaId: taskId, task: title, kind, skill, xp, source, n };
}
