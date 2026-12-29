import { describe, expect, it } from 'vitest';
import { withWrites } from '../../src/application/taskWrites';
import type { TaskWrite } from '../../src/ports';
import { aServerDaily, aServerHabit, aServerState, aServerTodo, taskId, TODAY } from '../fakes/serverGame';

const ITEMS = [{ id: 'a', title: 'One', done: true }, { id: 'b', title: 'Two', done: false }];
const STATE = aServerState({ tasks: [aServerDaily('d1'), aServerTodo('t1', { checklist: ITEMS })], habits: [aServerHabit('h1')] });
const after = (...writes: TaskWrite[]) => withWrites(STATE, writes);

describe('withWrites: the game with what the server has not told yet (H3 S13)', () => {
	it('has a new to-do, a new daily and a new habit, once each', () => {
		const said = { notes: '', tags: ['skill/atleta'] };
		const todo: TaskWrite = { kind: 'create', task: { ...said, id: taskId(1), kind: 'todo', title: 'Run', checklist: [{ id: 'x', title: 'Shoes' }], dueOn: '2026-11-12' } };
		// 2026-11-10 is a Tuesday.
		const daily: TaskWrite = { kind: 'create', task: { ...said, id: taskId(2), kind: 'daily', title: 'Stretch', checklist: [], weekdays: [2], difficulty: 'hard' } };
		const habit: TaskWrite = { kind: 'create', task: { ...said, id: taskId(3), kind: 'habit', title: 'Water', up: true, down: false } };

		const state = after(todo, daily, habit, todo, habit);

		expect(state.tasks.slice(2)).toEqual([
			aServerTodo(taskId(1), { title: 'Run', tags: ['skill/atleta'], skills: ['atleta'], createdOn: TODAY, dueOn: '2026-11-12', checklist: [{ id: 'x', title: 'Shoes', done: false }] }),
			aServerDaily(taskId(2), { title: 'Stretch', tags: ['skill/atleta'], skills: ['atleta'], createdOn: TODAY, difficulty: 'hard', weekdays: [2], yesterday: { due: false, done: false, open: false } }),
		]);
		expect(state.habits.slice(1)).toEqual([aServerHabit(taskId(3), { title: 'Water', tags: ['skill/atleta'], createdOn: TODAY, down: false })]);
	});

	it('changes only what a change says', () => {
		const state = after({ kind: 'edit', taskId: 't1', changes: { title: 'Call', tags: ['home', 'skill/orador'], checklist: [{ id: 'b', title: 'Two' }, { id: 'a', title: 'First' }, { id: 'c', title: 'New' }] } }, { kind: 'edit', taskId: 'd1', changes: { weekdays: [3] } }, { kind: 'edit', taskId: 'h1', changes: { down: false } });

		expect(state.tasks).toEqual([
			aServerDaily('d1', { weekdays: [3], today: { due: false, done: false } }),
			aServerTodo('t1', { title: 'Call', tags: ['home', 'skill/orador'], skills: ['orador'], checklist: [{ id: 'b', title: 'Two', done: false }, { id: 'a', title: 'First', done: true }, { id: 'c', title: 'New', done: false }] }),
		]);
		expect(state.habits).toEqual([aServerHabit('h1', { down: false })]);
	});

	it('loses what was deleted, whatever was done with it after', () => {
		const state = after({ kind: 'delete', taskId: 't1' }, { kind: 'complete', taskId: 't1', day: TODAY }, { kind: 'delete', taskId: 'h1' });

		expect(state.tasks.map(({ id }) => id)).toEqual(['d1']);
		expect(state.habits).toEqual([]);
	});

	it('has done today a to-do that went again as of today', () => {
		expect(after({ kind: 'complete', taskId: 't1', day: 'today' }).tasks[1]).toMatchObject({ doneOn: TODAY });
	});
});
