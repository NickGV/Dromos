import { describe, expect, it } from 'vitest';
import { taskStatuses } from '../../src/application/taskStatuses';
import type { ServerHabit, ServerTask } from '../../src/ports';
import { aServerDaily, aServerTodo, taskId } from '../fakes/serverGame';

const ID = taskId(1);
const HABIT: ServerHabit = { id: ID, kind: 'habit', title: 'Water', notes: '', alias: null, tags: [], createdOn: '2026-11-01', deletedOn: null, up: true, down: false };
const statusOf = (task: ServerTask | null, id = ID) => taskStatuses([id], new Map([[ID, task]])).get(id);

describe('taskStatuses: what the server says of a linked task (H3 S9)', () => {
	it.each([
		['an open to-do', aServerTodo(ID), { kind: 'open' }],
		['a to-do done', aServerTodo(ID, { doneOn: '2026-10-30' }), { kind: 'completed', completedOn: '2026-10-30' }],
		['a daily', aServerDaily(ID, { streak: 12 }), { kind: 'daily', streak: 12 }],
		['a task deleted', aServerTodo(ID, { deletedOn: '2026-11-02' }), { kind: 'deleted' }],
		['a to-do done and then deleted, which was done all the same (ADR-021)', aServerTodo(ID, { doneOn: '2026-10-30', deletedOn: '2026-11-02' }), { kind: 'completed', completedOn: '2026-10-30' }],
		['a task the server does not have', null, { kind: 'deleted' }],
		['a habit, which is never done', HABIT, { kind: 'open' }],
	] as const)('reads %s', (_name, task, status) => {
		expect(statusOf(task)).toEqual(status);
	});

	it('counts the subtasks of a to-do, open or done', () => {
		const checklist = [{ id: 'a', title: 'One', done: true }, { id: 'b', title: 'Two', done: false }];
		const counted = { done: 1, total: 2, items: [{ id: 'a', title: 'One', completed: true }, { id: 'b', title: 'Two', completed: false }] };

		expect(statusOf(aServerTodo(ID, { checklist }))).toEqual({ kind: 'open', checklist: counted });
		expect(statusOf(aServerTodo(ID, { checklist, doneOn: '2026-10-30' }))).toEqual({ kind: 'completed', completedOn: '2026-10-30', checklist: counted });
	});

	it('answers with the id as the note writes it, whatever its case', () => {
		const mixed = '3F2A1C8E-0000-4000-8000-00000000000a';

		expect(taskStatuses([mixed], new Map([[mixed.toLowerCase(), aServerTodo(mixed.toLowerCase())]]))).toEqual(new Map([[mixed, { kind: 'open' }]]));
	});

	it.each(['[invalid]', '12', 'my-task', `${ID} `, '3f2a1c8e-0000-9000-8000-000000000001', '3f2a1c8e-0000-4000-7000-000000000001'])('says that %s is not the id of a task', (id) => {
		expect(taskStatuses([id], new Map())).toEqual(new Map([[id, { kind: 'missing' }]]));
	});

	it('leaves out a task nobody asked for yet', () => {
		expect(taskStatuses([ID], new Map())).toEqual(new Map());
	});
});
