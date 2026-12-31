import { describe, expect, it } from 'vitest';
import { LoadHome, QuestState } from '../../src/application';
import type { CharacterNameResult } from '../../src/ports';
import { aBriefing, InMemoryBriefingRepository } from '../fakes/InMemoryBriefingRepository';
import { InMemoryCharacterRepository } from '../fakes/InMemoryCharacterRepository';
import { aServedGame, aServerCharacter, aServerState } from '../fakes/serverGame';

const STATS = { fuerza: 2, vitalidad: 5, inteligencia: 4, sabiduria: 0, espiritu: 1, disciplina: 3 };
const PLAYED = aServerState({ version: 7, character: aServerCharacter({ xp: 250, level: 3, xpIntoLevel: 50, xpToNext: 150, title: 'Aprendiz', stats: STATS, startedOn: '2026-11-01' }) });
const NICO = { name: 'Nico', title: 'Aprendiz', level: 3, totalXp: 250, xpIntoLevel: 50, xpToNext: 150, stats: STATS, gameStart: '2026-11-01' };
const IDLE_QUESTS = { quests: null, yesterday: [], habits: [], waiting: 0, lastSyncedAt: null, status: { kind: 'idle' } };

/** A home whose device has already heard of `state`. */
async function setup(state = PLAYED, note?: CharacterNameResult) {
	const characters = new InMemoryCharacterRepository(note);
	const briefings = new InMemoryBriefingRepository();
	const served = aServedGame(state);
	await served.game.state();
	return { ...served, characters, briefings, loadHome: new LoadHome({ characters, briefings, game: served.game, state: new QuestState() }) };
}

describe('LoadHome', () => {
	it('gives the name of the note and the progress of the last game known, asking the server nothing', async () => {
		const { loadHome, server } = await setup();

		const home = await loadHome.execute();

		expect(home).toEqual({ character: { kind: 'found', character: NICO }, briefing: { kind: 'missing' }, quests: IDLE_QUESTS, version: 7 });
		expect(server.asked).toEqual(['state']);
	});

	it('has an empty title while none was chosen', async () => {
		const { loadHome } = await setup(aServerState());

		expect((await loadHome.execute()).character).toMatchObject({ kind: 'found', character: { title: '', gameStart: null } });
	});

	it('says there is no game yet when this device has never heard of one', async () => {
		const { loadHome, settings } = await setup();
		settings.account = 'somebody else';

		expect(await loadHome.execute()).toMatchObject({ character: { kind: 'no-game' }, version: null });
	});

	it('returns the expected path when Character.md is missing', async () => {
		const missing = { kind: 'missing', path: 'Dromos/Character.md' } as const;
		const { loadHome } = await setup(PLAYED, missing);

		expect((await loadHome.execute()).character).toEqual(missing);
	});

	it('returns the briefing next to the character', async () => {
		const { loadHome, briefings } = await setup();
		const briefing = aBriefing();
		briefings.result = { kind: 'found', briefing };

		expect(await loadHome.execute()).toMatchObject({ character: { kind: 'found', character: NICO }, briefing: { kind: 'found', briefing } });
	});

	it('says so for each note that cannot be read, and never rejects', async () => {
		const { characters, game } = await setup();
		characters.failure = new Error('disk');
		const loadHome = new LoadHome({ characters, briefings: new InMemoryBriefingRepository(new Error('disk')), game, state: new QuestState() });

		expect(await loadHome.execute()).toMatchObject({ character: { kind: 'unreadable' }, briefing: { kind: 'unreadable' }, quests: IDLE_QUESTS });

		characters.failure = null;
		expect(await loadHome.execute()).toMatchObject({ character: { kind: 'found' }, briefing: { kind: 'unreadable' } });
	});

	it('reads the notes again on every call, so a hand edit or a new letter shows on reopen', async () => {
		const { loadHome, characters, briefings } = await setup();
		await loadHome.execute();
		characters.result = { kind: 'found', name: 'Nicolás' };
		const briefing = aBriefing();
		briefings.result = { kind: 'found', briefing };

		expect(await loadHome.execute()).toMatchObject({ character: { character: { ...NICO, name: 'Nicolás' } }, briefing: { kind: 'found', briefing } });
		expect(characters.loads).toBe(2);
		expect(briefings.loads).toBe(2);
	});
});
