import { describe, expect, it } from 'vitest';
import { questsOn, questsOfYesterday, stateOn } from '../../src/application/servedQuests';
import { aServerDaily, aServerState, aServerTodo, TODAY } from '../fakes/serverGame';

describe('questsOn (H3 S6)', () => {
	it('gives the dailies of today, then the open to-dos, the dated ones first', () => {
		const state = aServerState({
			tasks: [
				aServerTodo('undated'),
				aServerDaily('pending', { title: 'Read', skills: ['lector'] }),
				aServerDaily('done', { today: { due: true, done: true } }),
				aServerDaily('free', { today: { due: false, done: false } }),
				aServerTodo('late', { dueOn: '2026-11-08' }),
				aServerTodo('later', { dueOn: '2026-11-30' }),
				aServerTodo('finished', { doneOn: TODAY }),
			],
		});

		const quests = questsOn(stateOn(state, TODAY));

		expect(quests.map(({ id, completed, dueToday, dueDate }) => [id, completed, dueToday, dueDate])).toEqual([
			['pending', false, true, null],
			['done', true, true, null],
			['late', false, true, '2026-11-08'],
			['undated', false, false, null],
			['finished', true, false, null],
		]);
		expect(quests[0]).toEqual({ id: 'pending', title: 'Read', type: 'daily', completed: false, skillTags: ['skill/lector'], dueToday: true, dueDate: null });
	});

	it('counts the subtasks', () => {
		const checklist = [
			{ id: 'a', title: 'One', done: true },
			{ id: 'b', title: 'Two', done: false },
		];

		expect(questsOn(aServerState({ tasks: [aServerTodo('t', { checklist })] }))[0]?.checklist).toEqual({
			done: 1,
			total: 2,
			items: [
				{ id: 'a', title: 'One', completed: true },
				{ id: 'b', title: 'Two', completed: false },
			],
		});
	});

	it('reads a state of another day as of today: the dailies start again', () => {
		// 2026-11-10 is a Tuesday.
		const state = aServerState({
			today: '2026-11-09',
			tasks: [
				aServerDaily('every', { today: { due: true, done: true } }),
				aServerDaily('tuesdays', { weekdays: [2], today: { due: false, done: false } }),
				aServerDaily('mondays', { weekdays: [1] }),
				aServerTodo('due today', { dueOn: TODAY }),
				aServerTodo('done yesterday', { doneOn: '2026-11-09' }),
			],
		});

		expect(questsOn(stateOn(state, TODAY)).map(({ id, completed, dueToday }) => [id, completed, dueToday])).toEqual([
			['every', false, true],
			['tuesdays', false, true],
			['due today', false, true],
		]);
	});
});

describe('questsOfYesterday (H3 S12)', () => {
	it('gives the dailies of yesterday that can still be marked', () => {
		const state = aServerState({
			tasks: [
				aServerDaily('left', { yesterday: { due: true, done: false, open: true }, today: { due: true, done: true } }),
				aServerDaily('done', { yesterday: { due: true, done: true, open: true } }),
				aServerDaily('closed', { yesterday: { due: true, done: false, open: false } }),
				aServerDaily('free', { yesterday: { due: false, done: false, open: true } }),
				aServerTodo('a to-do'),
			],
		});

		expect(questsOfYesterday(state).map(({ id, completed }) => [id, completed])).toEqual([['left', false]]);
	});

	it('reads the day that has just passed from a state of that day, and nothing from an older one', () => {
		const tasks = [aServerDaily('left'), aServerDaily('done', { today: { due: true, done: true } }), aServerDaily('free', { today: { due: false, done: false } })];

		expect(questsOfYesterday(stateOn(aServerState({ today: '2026-11-09', tasks }), TODAY)).map(({ id }) => id)).toEqual(['left']);
		expect(questsOfYesterday(stateOn(aServerState({ today: '2026-11-08', tasks }), TODAY))).toEqual([]);
	});
});
