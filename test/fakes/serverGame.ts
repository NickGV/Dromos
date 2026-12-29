import { SendTask, ServedGame, TaskOutbox } from '../../src/application';
import { DEFAULT_RULES } from '../../src/domain';
import type { ServerCharacter, ServerDaily, ServerHabit, ServerLedgerRow, ServerSkill, ServerState, ServerTodo } from '../../src/ports';
import { FakeGameServer } from './FakeGameServer';
import { FixedClock } from './FixedClock';
import { InMemoryGameMemory } from './InMemoryGameMemory';
import { InMemoryWriteQueue } from './InMemoryWriteQueue';

export const TODAY = '2026-11-10';
export const NOW = new Date('2026-11-10T15:00:00.000Z');

/** A task id the server would accept, from a number. */
export function taskId(n: number): string {
	return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
}

const task = (id: string) => ({ id, title: `Task ${id}`, notes: '', alias: null, tags: [], createdOn: '2026-11-01', deletedOn: null, difficulty: 'easy', skills: [], checklist: [] }) as const;

/** An open to-do without a date; override any field. */
export function aServerTodo(id: string, overrides: Partial<ServerTodo> = {}): ServerTodo {
	return { ...task(id), kind: 'todo', dueOn: null, doneOn: null, ...overrides };
}

/** A daily of every day, not done yet; override any field. */
export function aServerDaily(id: string, overrides: Partial<ServerDaily> = {}): ServerDaily {
	return { ...task(id), kind: 'daily', weekdays: [0, 1, 2, 3, 4, 5, 6], streak: 0, today: { due: true, done: false }, yesterday: { due: true, done: false, open: true }, ...overrides };
}

/** A habit that can be scored for and against; override any field. */
export function aServerHabit(id: string, overrides: Partial<ServerHabit> = {}): ServerHabit {
	return { id, title: `Habit ${id}`, notes: '', alias: null, tags: [], createdOn: '2026-11-01', deletedOn: null, kind: 'habit', up: true, down: true, ...overrides };
}

/** A locked skill; override any field. */
export function aServerSkill(id: string, overrides: Partial<ServerSkill> = {}): ServerSkill {
	return { id, stat: 'sabiduria', unlockedOn: null, xp: 0, level: 0, xpIntoLevel: 0, xpToNext: null, rankIndex: null, todosDone: 0, ...overrides };
}

/** An unlocked skill at level 1; override any field. */
export function anUnlockedSkill(id: string, overrides: Partial<ServerSkill> = {}): ServerSkill {
	return aServerSkill(id, { unlockedOn: '2026-11-01', level: 1, xpToNext: 100, rankIndex: 0, ...overrides });
}

/** A character that has not done anything; override any field. */
export function aServerCharacter(overrides: Partial<ServerCharacter> = {}): ServerCharacter {
	return { xp: 0, level: 1, xpIntoLevel: 0, xpToNext: 100, title: null, stats: { fuerza: 0, vitalidad: 0, inteligencia: 0, sabiduria: 0, espiritu: 0, disciplina: 0 }, startedOn: null, completions: 0, ...overrides };
}

/** A to-do of 10 XP done today; override any field. */
export function aServerRow(title: string, overrides: Partial<ServerLedgerRow> = {}): ServerLedgerRow {
	return { day: TODAY, taskId: title, title, kind: 'todo', skill: null, xp: 10, source: 'complete', n: 1, imported: false, ...overrides };
}

/** A game that has just begun; override any field. */
export function aServerState(overrides: Partial<ServerState> = {}): ServerState {
	const { stages: _stages, ...rules } = DEFAULT_RULES;
	return {
		version: 1,
		today: TODAY,
		timeZone: 'America/Bogota',
		character: aServerCharacter(),
		gold: 0,
		tasks: [],
		habits: [],
		tags: [],
		skills: [],
		rewards: [],
		rules,
		...overrides,
	};
}

/** The game of a device that syncs with a server in memory. Each question is asked again: the clock of the shared answer always runs out. */
export function aServedGame(state: ServerState = aServerState()) {
	const server = new FakeGameServer(state);
	const memory = new InMemoryGameMemory();
	const clock = new FixedClock(NOW, TODAY);
	const settings = { account: 'me' };
	let elapsed = 0;
	const queue = new InMemoryWriteQueue();
	let keys = 0;
	/** The plugin opened again on the same device. */
	const reopen = () => {
		const account = () => settings.account;
		const outbox: TaskOutbox = new TaskOutbox({ server, queue, game: { last: () => game.last(), changed: () => game.changed() }, clock, account, newKey: () => `key-${(keys += 1)}` });
		const game = new ServedGame({ server, memory, clock, account, now: () => (elapsed += 10_000), flush: () => outbox.flush() });
		return { game, outbox };
	};
	return { server, memory, clock, settings, queue, ...reopen(), reopen };
}

/** What sends the tasks of the notes to a server in memory. Their ids are `taskId(1)`, `taskId(2)`… */
export function aTaskSender() {
	const server = new FakeGameServer(aServerState());
	const changes = { count: 0 };
	let ids = 0;
	const send = new SendTask({ server, game: { changed: () => void (changes.count += 1) }, newId: () => taskId((ids += 1)) });
	return { server, changes, send };
}
