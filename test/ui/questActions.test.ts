import { describe, expect, it } from 'vitest';
import type { SkillEntry } from '../../src/application';
import { newKindOf, playOf, skillChoices, tickOf } from '../../src/ui/containers/questActions';

describe('questActions: what a circle does (H3 S12)', () => {
	it('completes a row that is open, and takes back one that is done, on its day', () => {
		expect(playOf({ id: 'd1', completed: false }, '2026-11-10')).toEqual({ kind: 'complete', taskId: 'd1', day: '2026-11-10' });
		expect(playOf({ id: 'd1', completed: true }, '2026-11-09')).toEqual({ kind: 'undo', taskId: 'd1', day: '2026-11-09' });
	});

	it('ticks a subtask, or takes its tick back', () => {
		expect(tickOf('m1', { id: 'a', completed: false })).toEqual({ kind: 'tick', taskId: 'm1', itemId: 'a' });
		expect(tickOf('m1', { id: 'a', completed: true })).toEqual({ kind: 'untick', taskId: 'm1', itemId: 'a' });
	});
});

describe('skillChoices: what a quest can feed (H3 S12)', () => {
	it('lists the skills by name, with the ones it feeds that have no note', () => {
		const skills = [{ skill: { id: 'orador', name: 'Speaker' } }, { skill: { id: 'atleta', name: 'Athlete' } }] as unknown as SkillEntry[];

		expect(skillChoices(skills, ['orador', 'lost'])).toEqual([{ id: 'atleta', name: 'Athlete' }, { id: 'lost', name: 'lost' }, { id: 'orador', name: 'Speaker' }]);
		expect(skillChoices(null, [])).toEqual([]);
	});
});

describe('newKindOf: what a new quest starts as (H3 S12)', () => {
	it('is of the kind being looked at', () => {
		expect((['all', 'missions', 'todos', 'dailies', 'habits'] as const).map(newKindOf)).toEqual(['todo', 'todo', 'todo', 'daily', 'habit']);
	});
});
