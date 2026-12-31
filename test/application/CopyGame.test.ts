import { describe, expect, it } from 'vitest';
import { CopyGame } from '../../src/application';
import { GameServerError, type ServerPurseEntry } from '../../src/ports';
import { skill } from '../domain/skill/skillFixtures';
import { InMemoryCharacterRepository } from '../fakes/InMemoryCharacterRepository';
import { InMemoryDeviceStore } from '../fakes/InMemoryDeviceStore';
import { InMemoryGameCopy } from '../fakes/InMemoryGameCopy';
import { InMemorySkillRepository } from '../fakes/InMemorySkillRepository';
import { anUnlockedSkill, aServedGame, aServerCharacter, aServerRow, aServerState, NOW, TODAY } from '../fakes/serverGame';

const STATE = aServerState({
	character: aServerCharacter({ xp: 140, level: 2, xpIntoLevel: 40, xpToNext: 180, startedOn: '2026-11-02' }),
	skills: [anUnlockedSkill('lector', { xp: 40, xpIntoLevel: 40 })],
});
const anEntry = (kind: ServerPurseEntry['kind'], overrides: Partial<ServerPurseEntry> = {}): ServerPurseEntry => ({ day: TODAY, kind, what: kind, gold: 1, level: null, offer: null, taskId: null, taskDay: null, ...overrides });

function setup({ state = STATE, firstMonth = '2026-11' }: { state?: typeof STATE; firstMonth?: string | null } = {}) {
	const served = aServedGame(state);
	const { server, game, clock, settings } = served;
	server.rows = [aServerRow('Old', { imported: true }), aServerRow('Read', { skill: 'lector', xp: 40 })];
	server.gold = { offersBought: [], entries: [anEntry('opening', { gold: 30 }), anEntry('task'), anEntry('bonus', { what: 'Level 2', gold: 20, level: 2 }), anEntry('habit', { gold: -5 }), anEntry('purchase', { what: 'Coffee', gold: -20, offer: 'cafe' })] };
	const store = new InMemoryDeviceStore();
	const notes = new InMemoryGameCopy(firstMonth);
	const skills = new InMemorySkillRepository([skill({ id: 'lector' })]);
	const characters = new InMemoryCharacterRepository();
	const open = () => new CopyGame({ game, notes, skills, characters, store, clock, owner: () => settings.account });
	return { ...served, store, notes, skills, characters, copy: open(), open };
}

describe('CopyGame: the switch (H3 S14)', () => {
	it('is off until it is turned on here, and then writes nothing', async () => {
		const { copy, notes, server } = setup();

		await copy.execute();

		expect(copy.status()).toEqual({ kind: 'off' });
		expect([notes.copies, server.asked]).toEqual([0, []]);
	});

	it('copies at once when it is turned on, goes on in the next session, and stops when it is turned off', async () => {
		const { copy, notes, open } = setup();

		expect(await copy.turnOn()).toBeNull();
		expect(copy.status()).toEqual({ kind: 'on', copiedAt: NOW, trouble: null });
		expect(notes.copies).toBe(1);

		const later = open();
		await later.execute();
		expect(notes.copies).toBe(2);

		later.turnOff();
		await later.execute();
		expect([later.status(), notes.copies]).toEqual([{ kind: 'off' }, 2]);
	});

	it.each([
		['began after the ledger of the notes', aServerState({ character: aServerCharacter({ startedOn: '2026-12-01' }) })],
		['has not begun', aServerState()],
	])('is not turned on when the game of the server %s: it would write over a progress the server does not have', async (_what, state) => {
		const { copy, notes, characters } = setup({ state });

		expect(await copy.turnOn()).toBe('behind');

		expect([copy.status(), notes.copies, characters.saved]).toEqual([{ kind: 'off' }, 0, []]);
	});

	it('is not turned on when Character.md holds more XP than the server, whatever the months say', async () => {
		const { copy, notes, characters, skills } = setup();
		characters.xp = 2500;

		expect(await copy.turnOn()).toBe('behind');

		expect([copy.status(), characters.xp, notes.copies, skills.projections.size]).toEqual([{ kind: 'off' }, 2500, 0, 0]);
	});

	it('is not turned on in a folder without a character: the folder of the settings is wrong, or its notes have not arrived', async () => {
		const { copy, notes, characters, skills } = setup();
		characters.result = { kind: 'missing', path: 'Drom/Character.md' };

		expect(await copy.turnOn()).toBe('no-character');

		expect([notes.copies, skills.projections.size, copy.status()]).toEqual([0, 0, { kind: 'off' }]);
	});

	it('is turned on in a vault that never had a ledger', async () => {
		expect(await setup({ state: aServerState(), firstMonth: null }).copy.turnOn()).toBeNull();
	});

	it('stays off when the server does not answer', async () => {
		const { copy, server } = setup();
		server.failure = new GameServerError('offline');

		expect(await copy.turnOn()).toBe('no-answer');
		expect(copy.status()).toEqual({ kind: 'off' });
	});

	it('is of the account and the folder it was turned on with: the notes are of one game', async () => {
		const { copy, settings, notes } = setup();
		await copy.turnOn();

		settings.account = 'someone';
		await copy.execute();

		expect([copy.status(), notes.copies]).toEqual([{ kind: 'off' }, 1]);
	});

	it('writes nothing of an account that was changed while the server answered', async () => {
		const { copy, settings, notes, server } = setup();
		await copy.turnOn();
		const ask = server.purse.bind(server);
		server.game = { ...server.game, version: 2 };
		server.purse = (from, to) => {
			settings.account = 'someone';
			return ask(from, to);
		};

		await copy.execute();

		expect(notes.copies).toBe(1);
	});
});

describe('CopyGame: what it writes (H3 S14)', () => {
	it('writes the rows that did not come with the import, and the purchases and the level bonuses (ADR-019)', async () => {
		const { copy, notes } = setup();

		await copy.turnOn();

		expect(notes.rows).toEqual([{ date: TODAY, habiticaId: 'Read', task: 'Read', kind: 'todo', skill: 'lector', xp: 40, source: 'complete', n: 1 }]);
		expect(notes.entries).toEqual([
			{ date: TODAY, kind: 'bonus', what: 'Level 2', gold: 20, level: 2, offer: null },
			{ date: TODAY, kind: 'purchase', what: 'Coffee', gold: -20, level: null, offer: 'cafe' },
		]);
	});

	it('writes the progress of the character and of each skill', async () => {
		const { copy, characters, skills } = setup();

		await copy.turnOn();

		expect(characters.saved).toEqual([{ level: 2, totalXp: 140, xpToNext: 180, stats: STATE.character.stats, gameStart: '2026-11-02', lastSync: NOW.toISOString() }]);
		expect([...skills.projections]).toEqual([['lector', { unlocked: true, unlockedOn: '2026-11-01', level: 1, xp: 40, xpToNext: 100 }]]);
	});

	it('writes the rest when a note cannot be written, says so, and tries again the next time', async () => {
		const { copy, notes, characters, skills } = setup();
		await copy.turnOn();
		characters.saved.length = 0;
		notes.failure = new Error('disk');
		skills.failWith = new Error('yaml');

		await copy.execute();
		expect([characters.saved.length, copy.status()]).toEqual([1, { kind: 'on', copiedAt: NOW, trouble: 'partial' }]);

		notes.failure = null;
		skills.failWith = null;
		await copy.execute();
		expect(copy.status()).toEqual({ kind: 'on', copiedAt: NOW, trouble: null });
	});

	it('writes nothing and says so when the server stops answering in the middle', async () => {
		const { copy, notes, server } = setup();
		await copy.turnOn();
		server.failure = new GameServerError('offline');

		await copy.execute();

		expect([notes.copies, copy.status()]).toEqual([1, { kind: 'on', copiedAt: NOW, trouble: 'no-answer' }]);
	});

	it('makes one copy at a time', async () => {
		const { copy, notes } = setup();
		await copy.turnOn();
		let atOnce = 0;
		let most = 0;
		const add = notes.addRows.bind(notes);
		notes.addRows = async (rows) => {
			most = Math.max(most, (atOnce += 1));
			await Promise.resolve();
			return add(rows).finally(() => (atOnce -= 1));
		};

		await Promise.all([copy.execute(), copy.execute()]);

		expect([most, notes.copies]).toEqual([1, 3]);
	});
});

describe('CopyGame: a progress the server does not have (H3 S14)', () => {
	const withXp = (xp: number) => ({ ...STATE, version: xp, character: { ...STATE.character, xp }, skills: [anUnlockedSkill('lector', { xp })] });

	it('looks at every copy, not only when it is turned on: the notes may arrive later', async () => {
		const { copy, notes, characters, server } = setup();
		await copy.turnOn();
		notes.firstMonth = '2026-01';
		server.game = withXp(200);
		await copy.execute();
		expect([copy.status(), characters.xp]).toEqual([{ kind: 'on', copiedAt: NOW, trouble: 'behind' }, 140]);

		notes.firstMonth = '2026-11';
		characters.xp = 2500;
		await copy.execute();
		expect([copy.status(), characters.xp, notes.copies]).toEqual([{ kind: 'on', copiedAt: NOW, trouble: 'behind' }, 2500, 1]);

		server.game = withXp(2510);
		await copy.execute();
		expect([copy.status(), characters.xp, notes.copies]).toEqual([{ kind: 'on', copiedAt: NOW, trouble: null }, 2510, 2]);
	});

	it('takes down what it wrote itself, also after being off: something was undone', async () => {
		const { copy, characters, skills, server, open } = setup();
		await copy.turnOn();
		copy.turnOff();
		server.game = withXp(30);

		expect(await open().turnOn()).toBeNull();

		expect([characters.xp, skills.projections.get('lector')?.xp]).toEqual([30, 30]);
	});

	it('remembers what it wrote in the character at once: Obsidian may be closed before the copy ends', async () => {
		const { copy, notes, characters, server, open } = setup();
		await copy.turnOn();
		server.game = withXp(200);
		let isWriting = (): void => undefined;
		const writing = new Promise<void>((resolve) => (isWriting = resolve));
		const add = notes.addRows.bind(notes);
		notes.addRows = () => {
			isWriting();
			return new Promise(() => undefined);
		};
		void copy.execute();
		await writing;

		notes.addRows = add;
		server.game = { ...withXp(190), version: 201 };
		const later = open();
		await later.execute();

		expect([characters.xp, later.status()]).toEqual([190, { kind: 'on', copiedAt: NOW, trouble: null }]);
	});

	it('leaves a skill note that holds more than the server as it is, writes the rest and says so', async () => {
		const { copy, characters, skills, notes, server } = setup();
		await copy.turnOn();
		skills.projections.set('lector', { unlocked: true, unlockedOn: '2026-11-01', level: 9, xp: 900, xpToNext: 100 });
		server.game = withXp(200);

		await copy.execute();

		expect([skills.projections.get('lector')?.xp, characters.xp, notes.copies]).toEqual([900, 200, 2]);
		expect(copy.status()).toEqual({ kind: 'on', copiedAt: NOW, trouble: 'skills-ahead' });
	});
});
