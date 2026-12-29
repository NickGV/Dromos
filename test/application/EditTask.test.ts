import { describe, expect, it } from 'vitest';
import { blankDraft, draftOf, draftProblem, EditTask, QuestState, SyncQuests, type TaskDraft } from '../../src/application';
import { GameServerError, type ServerState, type TaskWrite } from '../../src/ports';
import type { FakeGameServer } from '../fakes/FakeGameServer';
import { aServedGame, aServerDaily, aServerHabit, aServerState, aServerTodo, taskId } from '../fakes/serverGame';

const TODO = aServerTodo('t1', { title: 'Call', notes: 'At nine', tags: ['home', 'skill/orador'], skills: ['orador'], dueOn: '2026-11-12', checklist: [{ id: 'a', title: 'One', done: true }, { id: 'b', title: 'Two', done: false }] });
const DAILY = aServerDaily('d1', { title: 'Read', weekdays: [1, 3], difficulty: 'hard' });

async function setup(state: ServerState = aServerState({ tasks: [TODO, DAILY] })) {
	const { server, game, clock, outbox } = aServedGame(state);
	const quests = new QuestState();
	const sync = new SyncQuests({ game, clock, state: quests, outbox, isConfigured: () => true });
	await sync.execute();
	let items = 0;
	return { server, game, outbox, quests, edit: new EditTask({ outbox, quests: sync, newId: () => `item-${(items += 1)}` }) };
}

const written = (server: FakeGameServer): TaskWrite[] => server.sent.map(({ write }) => write);

const draft = (changes: Partial<TaskDraft> = {}): TaskDraft => ({ ...blankDraft(), title: 'Run', ...changes });

describe('draftOf and blankDraft: what the card starts with (H3 S12)', () => {
	it('is what the task says', () => {
		expect(draftOf(TODO)).toEqual({ title: 'Call', notes: 'At nine', difficulty: 'easy', skills: ['orador'], dueOn: '2026-11-12', weekdays: [], up: true, down: false, checklist: [{ id: 'a', title: 'One' }, { id: 'b', title: 'Two' }] });
		expect(draftOf(DAILY)).toMatchObject({ difficulty: 'hard', dueOn: null, weekdays: [1, 3] });
	});

	it('is an easy quest of every day when it is new', () => {
		expect(blankDraft()).toEqual({ title: '', notes: '', difficulty: 'easy', skills: [], dueOn: null, weekdays: [0, 1, 2, 3, 4, 5, 6], up: true, down: false, checklist: [] });
	});
});

describe('draftProblem: what keeps it from being saved', () => {
	it.each([
		['todo', draft(), null],
		['todo', draft({ title: '  ' }), 'no-title'],
		['todo', draft({ weekdays: [] }), null],
		['daily', draft({ weekdays: [] }), 'no-days'],
		['habit', draft({ weekdays: [] }), null],
		['habit', draft({ up: false }), 'no-direction'],
	] as const)('of a %s: %o is %s', (kind, what, problem) => {
		expect(draftProblem(kind, what)).toBe(problem);
	});
});

describe('EditTask.create (H3 S12)', () => {
	it('creates a to-do with its day and without the lines left empty', async () => {
		const { server, edit } = await setup();

		expect(await edit.create(taskId(1), 'todo', draft({ title: ' Run ', dueOn: '2026-11-20', skills: ['atleta'], checklist: [{ id: null, title: ' Shoes ' }, { id: null, title: ' ' }] }))).toEqual({ kind: 'saved' });

		expect(written(server)).toEqual([{ kind: 'create', task: { id: taskId(1), kind: 'todo', title: 'Run', notes: '', tags: ['skill/atleta'], difficulty: 'easy', dueOn: '2026-11-20', checklist: [{ id: 'item-1', title: 'Shoes' }] } }]);
	});

	it('creates a daily with its days', async () => {
		const { server, edit } = await setup();

		await edit.create(taskId(1), 'daily', draft({ weekdays: [5, 1], dueOn: '2026-11-20' }));

		expect(written(server)).toEqual([{ kind: 'create', task: { id: taskId(1), kind: 'daily', title: 'Run', notes: '', tags: [], difficulty: 'easy', weekdays: [1, 5], checklist: [] } }]);
	});

	it('waits without a connection, is in the list, and is made once when its answer was lost (H3 S13)', async () => {
		const { server, edit, outbox, quests } = await setup();
		server.losesAnswers = true;

		expect(await edit.create(taskId(1), 'todo', draft())).toEqual({ kind: 'waiting' });
		expect(quests.snapshot()).toMatchObject({ waiting: 1 });
		expect(quests.snapshot().quests?.map(({ title }) => title)).toContain('Run');

		server.losesAnswers = false;
		await outbox.flush();
		expect(written(server)).toHaveLength(1);
		expect(outbox.waiting()).toBe(0);
	});

	it('can be changed, and one of its subtasks ticked, before the server has heard of it (H3 S13)', async () => {
		const { server, edit, outbox } = await setup();
		server.failure = new GameServerError('offline');
		await edit.create(taskId(1), 'todo', draft({ checklist: [{ id: null, title: 'Shoes' }] }));
		const made = edit.find(taskId(1));
		if (made === null) throw new Error('the quest is not there');
		await edit.save(made, { ...draftOf(made), title: 'Run far' });
		await outbox.send({ kind: 'tick', taskId: taskId(1), itemId: 'item-1' }, 'Run far');

		expect(edit.find(taskId(1))).toMatchObject({ title: 'Run far', checklist: [{ id: 'item-1', title: 'Shoes', done: true }] });

		server.failure = null;
		await outbox.flush();
		expect(written(server).map(({ kind }) => kind)).toEqual(['create', 'edit', 'tick']);
	});
});

describe('EditTask.save (H3 S12)', () => {
	it('sends only what changed', async () => {
		const { server, edit } = await setup();

		await edit.save(TODO, { ...draftOf(TODO), dueOn: null });
		await edit.save(TODO, { ...draftOf(TODO), title: 'Call home', notes: '', difficulty: 'hard' });
		await edit.save(DAILY, { ...draftOf(DAILY), weekdays: [3, 1, 5] });

		expect(written(server)).toEqual([
			{ kind: 'edit', taskId: 't1', changes: { dueOn: null } },
			{ kind: 'edit', taskId: 't1', changes: { title: 'Call home', notes: '', difficulty: 'hard' } },
			{ kind: 'edit', taskId: 'd1', changes: { weekdays: [1, 3, 5] } },
		]);
	});

	it('keeps the tags that are not of a skill, and the id of each subtask that stays, which keeps its tick', async () => {
		const { server, edit } = await setup();

		await edit.save(TODO, { ...draftOf(TODO), skills: ['atleta'], checklist: [{ id: 'b', title: 'Two' }, { id: null, title: 'New' }, { id: 'a', title: '' }] });

		expect(written(server)).toEqual([{ kind: 'edit', taskId: 't1', changes: { tags: ['home', 'skill/atleta'], checklist: [{ id: 'b', title: 'Two' }, { id: 'item-1', title: 'New' }] } }]);
	});

	it('asks nothing when nothing changed', async () => {
		const { server, edit } = await setup();

		expect(await edit.save(DAILY, { ...draftOf(DAILY), title: ' Read ', weekdays: [3, 1] })).toEqual({ kind: 'saved' });
		expect(server.sent).toEqual([]);
	});

	it.each([
		[new GameServerError('not-found'), { kind: 'refused', reason: 'gone' }],
		[new GameServerError('offline'), { kind: 'waiting' }],
		[new Error('boom'), { kind: 'refused', reason: 'not-valid' }],
	])('says what came of it: %s', async (failure, outcome) => {
		const { server, edit } = await setup();
		server.failure = failure;

		expect(await edit.save(TODO, { ...draftOf(TODO), title: 'Other' })).toEqual(outcome);
	});
});

describe('EditTask.remove and EditTask.find (H3 S12)', () => {
	it('deletes it; one that is not there any more is deleted all the same', async () => {
		const { server, edit } = await setup();

		expect(await edit.remove(TODO)).toEqual({ kind: 'saved' });
		expect(written(server)).toEqual([{ kind: 'delete', taskId: 't1' }]);
		server.failure = new GameServerError('not-found');
		expect(await edit.remove(TODO)).toEqual({ kind: 'saved' });
	});

	it('finds the task this device knows', async () => {
		const { edit } = await setup();

		expect(edit.find('t1')).toEqual(TODO);
		expect(edit.find('other')).toBeNull();
	});

	it('asks the server again after a change', async () => {
		const { server, game, edit } = await setup();
		await edit.save(TODO, { ...draftOf(TODO), title: 'Other' });
		await game.state();

		expect(server.asked.filter((question) => question === 'state')).toHaveLength(2);
	});
});

describe('EditTask: habits (H3 S12)', () => {
	const HABIT = aServerHabit('h1', { title: 'Water', tags: ['home'], down: false });
	const withHabit = () => setup(aServerState({ habits: [HABIT] }));

	it('creates one with what a habit has', async () => {
		const { server, edit } = await setup();

		await edit.create(taskId(1), 'habit', draft({ down: true, skills: ['atleta'], dueOn: '2026-11-20', checklist: [{ id: null, title: 'Shoes' }] }));

		expect(written(server)).toEqual([{ kind: 'create', task: { id: taskId(1), kind: 'habit', title: 'Run', notes: '', tags: [], up: true, down: true } }]);
	});

	it('finds it, and changes only what changed', async () => {
		const { server, edit } = await withHabit();
		expect(edit.find('h1')).toEqual(HABIT);
		expect(draftOf(HABIT)).toMatchObject({ title: 'Water', up: true, down: false });

		await edit.save(HABIT, { ...draftOf(HABIT), down: true });
		await edit.save(HABIT, draftOf(HABIT));

		expect(written(server)).toEqual([{ kind: 'edit', taskId: 'h1', changes: { down: true } }]);
	});
});
