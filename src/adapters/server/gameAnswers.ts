import { STAT_IDS, type CurveConfig, type Difficulty } from '../../domain';
import type { ServerCharacter, ServerDaily, ServerGoldMoved, ServerHabit, ServerLedgerRow, ServerPlayed, ServerPurse, ServerPurseEntry, ServerReward, ServerRules, ServerSkill, ServerState, ServerTask, ServerTodo } from '../../ports';
import { dayFrom, flagFrom, listFrom, nullable, numberFrom, oneOf, recordFrom, recordOf, textFrom, wholeFrom } from './answers';

const DIFFICULTIES = ['trivial', 'easy', 'medium', 'hard'] as const satisfies readonly Difficulty[];

const maybeDay = nullable(dayFrom);
const maybeText = nullable(textFrom);
export const difficultyFrom = oneOf(DIFFICULTIES);
const byDifficulty = recordOf(DIFFICULTIES, numberFrom);

/** The answer of `GET /v1/state`. Throws when it is not one; a field this version does not know is left out. */
export function stateFrom(json: unknown): ServerState {
	const state = recordFrom(json);
	return {
		version: wholeFrom(state.version),
		today: dayFrom(state.today),
		timeZone: textFrom(state.timeZone),
		character: characterFrom(state.character),
		gold: wholeFrom(state.gold),
		tasks: listFrom(state.tasks, playedTaskFrom),
		habits: listFrom(state.habits, habitFrom),
		tags: listFrom(state.tags, textFrom),
		skills: listFrom(state.skills, skillFrom),
		rewards: listFrom(state.rewards, rewardFrom),
		rules: rulesFrom(state.rules),
	};
}

/** The rows of the answer of `GET /v1/ledger`. */
export function ledgerFrom(json: unknown): ServerLedgerRow[] {
	return listFrom(recordFrom(json).rows, ledgerRowFrom);
}

export function ledgerRowFrom(json: unknown): ServerLedgerRow {
	const row = recordFrom(json);
	return {
		day: dayFrom(row.day),
		taskId: textFrom(row.taskId),
		title: textFrom(row.title),
		kind: oneOf(['todo', 'daily'])(row.kind),
		skill: maybeText(row.skill),
		xp: wholeFrom(row.xp),
		source: oneOf(['complete', 'revert', 'streak'])(row.source),
		n: wholeFrom(row.n),
		imported: flagFrom(row.imported),
	};
}

/** The answer of `GET /v1/purse`, without the balance, which the state says. */
export function purseFrom(json: unknown): ServerPurse {
	const purse = recordFrom(json);
	return { offersBought: listFrom(purse.offersBought, textFrom), entries: listFrom(purse.entries, purseEntryFrom) };
}

/** The answer of a write that moves gold. */
export function goldMovedFrom(json: unknown): ServerGoldMoved {
	const { gold, balance } = recordFrom(json);
	return { gold: wholeFrom(gold), balance: wholeFrom(balance) };
}

/** What the answer of a completion, or of one taken back, moved. */
export function playedFrom(json: unknown): Omit<ServerPlayed, 'version'> {
	const { xp, gold, streak } = recordFrom(json);
	return { xp: wholeFrom(xp), gold: wholeFrom(gold), streak: wholeFrom(streak) };
}

function purseEntryFrom(json: unknown): ServerPurseEntry {
	const entry = recordFrom(json);
	return {
		day: dayFrom(entry.day),
		kind: oneOf(['purchase', 'bonus', 'task', 'streak', 'habit', 'opening'])(entry.kind),
		what: textFrom(entry.what),
		gold: wholeFrom(entry.gold),
		level: nullable(wholeFrom)(entry.level),
		offer: maybeText(entry.offer),
		taskId: maybeText(entry.taskId),
		taskDay: maybeDay(entry.taskDay),
	};
}

/** The tasks of the answer of `GET /v1/tasks`. */
export function tasksFrom(json: unknown): ServerTask[] {
	return listFrom(recordFrom(json).tasks, taskFrom);
}

export function taskFrom(json: unknown): ServerTask {
	return recordFrom(json).kind === 'habit' ? habitFrom(json) : playedTaskFrom(json);
}

function characterFrom(json: unknown): ServerCharacter {
	const character = recordFrom(json);
	return {
		xp: wholeFrom(character.xp),
		level: wholeFrom(character.level),
		xpIntoLevel: wholeFrom(character.xpIntoLevel),
		xpToNext: wholeFrom(character.xpToNext),
		title: maybeText(character.title),
		stats: recordOf(STAT_IDS, wholeFrom)(character.stats),
		startedOn: maybeDay(character.startedOn),
		completions: wholeFrom(character.completions),
	};
}

function playedTaskFrom(json: unknown): ServerTodo | ServerDaily {
	const task = recordFrom(json);
	const kind = oneOf(['todo', 'daily'])(task.kind);
	const played = {
		...baseFrom(task),
		difficulty: difficultyFrom(task.difficulty),
		skills: listFrom(task.skills, textFrom),
		checklist: listFrom(task.checklist, (value) => {
			const item = recordFrom(value);
			return { id: textFrom(item.id), title: textFrom(item.title), done: flagFrom(item.done) };
		}),
	};
	if (kind === 'todo') return { ...played, kind, dueOn: maybeDay(task.dueOn), doneOn: maybeDay(task.doneOn) };

	const [today, yesterday] = [recordFrom(task.today), recordFrom(task.yesterday)];
	return {
		...played,
		kind,
		weekdays: listFrom(task.weekdays, weekdayFrom),
		streak: wholeFrom(task.streak),
		today: { due: flagFrom(today.due), done: flagFrom(today.done) },
		yesterday: { due: flagFrom(yesterday.due), done: flagFrom(yesterday.done), open: flagFrom(yesterday.open) },
	};
}

function habitFrom(json: unknown): ServerHabit {
	const habit = recordFrom(json);
	return { ...baseFrom(habit), kind: oneOf(['habit'])(habit.kind), up: flagFrom(habit.up), down: flagFrom(habit.down) };
}

function baseFrom(task: Readonly<Record<string, unknown>>) {
	return {
		id: textFrom(task.id),
		title: textFrom(task.title),
		notes: textFrom(task.notes),
		alias: maybeText(task.alias),
		tags: listFrom(task.tags, textFrom),
		createdOn: dayFrom(task.createdOn),
		deletedOn: maybeDay(task.deletedOn),
	};
}

export function weekdayFrom(value: unknown): number {
	const weekday = wholeFrom(value);
	if (weekday < 0 || weekday > 6) throw new Error('expected a weekday');
	return weekday;
}

function skillFrom(json: unknown): ServerSkill {
	const skill = recordFrom(json);
	return {
		id: textFrom(skill.id),
		stat: oneOf(STAT_IDS)(skill.stat),
		unlockedOn: maybeDay(skill.unlockedOn),
		xp: wholeFrom(skill.xp),
		level: wholeFrom(skill.level),
		xpIntoLevel: wholeFrom(skill.xpIntoLevel),
		xpToNext: nullable(wholeFrom)(skill.xpToNext),
		rankIndex: nullable(wholeFrom)(skill.rankIndex),
		todosDone: wholeFrom(skill.todosDone),
	};
}

function rewardFrom(json: unknown): ServerReward {
	const reward = recordFrom(json);
	return { id: textFrom(reward.id), name: textFrom(reward.name), notes: textFrom(reward.notes), price: wholeFrom(reward.price) };
}

function rulesFrom(json: unknown): ServerRules {
	const rules = recordFrom(json);
	const [xp, gold] = [recordFrom(rules.xp), recordFrom(rules.gold)];
	return {
		xp: { todo: byDifficulty(xp.todo), daily: byDifficulty(xp.daily), streakBonus: recordOf(['every', 'xp'], numberFrom)(xp.streakBonus) },
		characterCurve: curveFrom(rules.characterCurve),
		skillCurve: curveFrom(rules.skillCurve),
		rankLevels: listFrom(rules.rankLevels, numberFrom),
		goldPerLevel: numberFrom(rules.goldPerLevel),
		gold: { todo: byDifficulty(gold.todo), daily: byDifficulty(gold.daily), streakBonus: numberFrom(gold.streakBonus), habit: recordOf(['up', 'down'], numberFrom)(gold.habit) },
	};
}

function curveFrom(json: unknown): CurveConfig {
	return recordOf(['base', 'exponent'], numberFrom)(json);
}
