import { describe, expect, it } from 'vitest';
import { detectEvents, levelsOf, type Levels } from '../../src/application/gameEvents';
import { RANK_LEVELS } from '../../src/domain';
import { skill } from '../domain/skill/skillFixtures';
import { anUnlockedSkill, aServerCharacter, aServerSkill, aServerState } from '../fakes/serverGame';

const ranks = [0, 1, 2, 3, 4].map((index) => ({ name: `Rank ${index}`, description: '' }));
const lector = { skill: skill({ id: 'lector', name: 'Lector', ranks }) };
const atleta = { skill: skill({ id: 'atleta', name: 'Atleta' }) };

const levels = (character: number, skills: Record<string, number> = {}, curves = 'same'): Levels => ({ curves, character, skills });
const detect = (before: Levels, after: Levels) => detectEvents(before, after, [atleta, lector], RANK_LEVELS);

describe('levelsOf', () => {
	it('is the level of the character and of each skill, 0 while locked', () => {
		const state = aServerState({ character: aServerCharacter({ level: 4 }), skills: [anUnlockedSkill('lector', { level: 2 }), aServerSkill('atleta')] });

		expect(levelsOf(state)).toMatchObject({ character: 4, skills: { lector: 2, atleta: 0 } });
	});

	it('knows the curves they were counted with', () => {
		const state = aServerState();
		const bent = { ...state, rules: { ...state.rules, skillCurve: { base: 1, exponent: 1 } } };

		expect(levelsOf(bent).curves).not.toBe(levelsOf(state).curves);
		expect(levelsOf({ ...state, rules: { ...state.rules, goldPerLevel: 99 } }).curves).toBe(levelsOf(state).curves);
	});
});

describe('detectEvents (S8)', () => {
	it('reports nothing when no level changed, nor one that went down', () => {
		expect(detect(levels(3, { lector: 5 }), levels(3, { lector: 5 }))).toEqual([]);
		expect(detect(levels(3, { lector: 5 }), levels(2, { lector: 4 }))).toEqual([]);
	});

	it('reports an unlock once and not as a level-up', () => {
		expect(detect(levels(1), levels(1, { lector: 1 }))).toEqual([{ kind: 'skill-unlocked', skillId: 'lector', name: 'Lector' }]);
		expect(detect(levels(1, { lector: 0 }), levels(1, { lector: 3 }))).toEqual([{ kind: 'skill-unlocked', skillId: 'lector', name: 'Lector' }]);
	});

	it('reports a level-up inside a rank without a rank change', () => {
		expect(detect(levels(1, { lector: 1 }), levels(1, { lector: 2 }))).toEqual([{ kind: 'skill-level', skillId: 'lector', name: 'Lector', level: 2, rank: 'Rank 0', rankChanged: false }]);
	});

	it('reports the rank change when the level crosses a rank threshold', () => {
		expect(detect(levels(1, { lector: 4 }), levels(1, { lector: 5 }))).toEqual([{ kind: 'skill-level', skillId: 'lector', name: 'Lector', level: 5, rank: 'Rank 1', rankChanged: true }]);
	});

	it('names no rank when the note does not describe it', () => {
		expect(detect(levels(1, { atleta: 1 }), levels(1, { atleta: 2 }))).toMatchObject([{ kind: 'skill-level', rank: null }]);
	});

	it('lists the character first, then the skills in the order given', () => {
		expect(detect(levels(1, { lector: 1 }), levels(2, { lector: 2, atleta: 1 })).map((event) => event.kind)).toEqual(['character-level', 'skill-unlocked', 'skill-level']);
	});

	it('leaves out a skill without a note: there is no name to say', () => {
		expect(detect(levels(1), levels(1, { ghost: 1 }))).toEqual([]);
	});

	it('does not celebrate the levels a changed curve moved, but an unlock is one', () => {
		expect(detect(levels(1, { lector: 1 }), levels(9, { lector: 8, atleta: 2 }, 'other'))).toEqual([{ kind: 'skill-unlocked', skillId: 'atleta', name: 'Atleta' }]);
	});
});
