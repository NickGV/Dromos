import { describe, expect, it } from 'vitest';
import { ledgerFrom, purseFrom, stateFrom, tasksFrom } from '../../../src/adapters/server/gameAnswers';
import { serverFixture } from '../../fixtures/server';

/** Sets the value at `path` of a copy of the answer; `undefined` takes the field away. */
async function changed(name: 'state' | 'ledger' | 'purse' | 'tasks', path: string, value: unknown): Promise<unknown> {
	const answer = await serverFixture(name);
	const keys = path.split('.');
	const last = keys.pop() ?? '';
	const parent = keys.reduce<Record<string, unknown>>((node, key) => node[key] as Record<string, unknown>, answer as Record<string, unknown>);
	if (value === undefined) delete parent[last];
	else parent[last] = value;
	return answer;
}

describe('stateFrom (H3 S4)', () => {
	it('gives the whole answer of the server, field by field', async () => {
		const answer = await serverFixture('state');

		expect(stateFrom(answer)).toEqual(answer);
	});

	it('reads again what it gave, so the device can keep it', async () => {
		const state = stateFrom(await serverFixture('state'));

		expect(stateFrom(JSON.parse(JSON.stringify(state)))).toEqual(state);
	});

	it('leaves out a field this version does not know', async () => {
		expect(stateFrom(await changed('state', 'weather', 'rain'))).toEqual(await serverFixture('state'));
		expect(stateFrom(await changed('state', 'tasks.0.color', 'red'))).toEqual(await serverFixture('state'));
	});

	it.each([
		['version', '20'],
		['version', undefined],
		['today', '2026-13-01'],
		['today', '2026-12-2'],
		['character', null],
		['character.xp', Number.NaN],
		['character.level', 1.5],
		['character.stats.fuerza', undefined],
		['character.startedOn', 7],
		['gold', null],
		['tasks', {}],
		['tasks.0.kind', 'habit'],
		['tasks.0.today', undefined],
		['tasks.0.today.done', 'yes'],
		['tasks.0.weekdays', [7]],
		['tasks.2.difficulty', 'epic'],
		['tasks.2.checklist.0.id', undefined],
		['tasks.2.doneOn', undefined],
		['habits.0.up', 1],
		['skills.0.stat', 'suerte'],
		['skills.0.xpToNext', undefined],
		['rewards.0.price', '20'],
		['rules.xp.todo.hard', undefined],
		['rules.gold.habit', undefined],
	])('does not take an answer whose %s is %j', async (path, value) => {
		const answer = await changed('state', path, value);

		expect(() => stateFrom(answer)).toThrow();
	});

	it('does not take an answer of something else', () => {
		for (const answer of [null, 'text', 7, [], {}]) expect(() => stateFrom(answer)).toThrow();
	});
});

describe('ledgerFrom (H3 S6)', () => {
	it('gives every row as the server sent it', async () => {
		const answer = (await serverFixture('ledger')) as { rows: unknown[] };

		expect(answer.rows.length).toBeGreaterThan(4);
		expect(ledgerFrom(answer)).toEqual(answer.rows);
	});

	it.each([
		['rows', undefined],
		['rows.0.day', null],
		['rows.0.xp', '8'],
		['rows.0.kind', 'habit'],
		['rows.0.source', 'gift'],
		['rows.0.skill', undefined],
		['rows.0.imported', undefined],
	])('does not take an answer whose %s is %j', async (path, value) => {
		const answer = await changed('ledger', path, value);

		expect(() => ledgerFrom(answer)).toThrow();
	});
});

describe('purseFrom and tasksFrom (H3 S9, S11)', () => {
	it.each([
		['offersBought', undefined],
		['entries.0.gold', 1.5],
		['entries.0.kind', 'gift'],
		['entries.0.taskDay', undefined],
	])('does not take a purse whose %s is %j', async (path, value) => {
		const answer = await changed('purse', path, value);

		expect(() => purseFrom(answer)).toThrow();
	});

	it('gives a task of any kind, whatever its state', async () => {
		const { habits } = (await serverFixture('state')) as { habits: unknown[] };
		const { tasks } = (await serverFixture('tasks')) as { tasks: unknown[] };

		expect(tasksFrom({ tasks: [...tasks, ...habits] })).toEqual([...tasks, ...habits]);
	});

	it.each([
		['tasks', undefined],
		['tasks.0.kind', 'reward'],
		['tasks.0.deletedOn', undefined],
	])('does not take tasks whose %s is %j', async (path, value) => {
		const answer = await changed('tasks', path, value);

		expect(() => tasksFrom(answer)).toThrow();
	});
});
