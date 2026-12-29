import { describe, expect, it } from 'vitest';
import { LoadAvatar, type LoadAvatarDeps } from '../../src/application/LoadAvatar';
import { LATER_STAGE_IDS, stageProgress, type Book, type Campaign, type Skill } from '../../src/domain';
import { DEFAULT_RULES } from '../../src/domain/rules/GameRules';
import type { RememberedGame, RulesLoadResult, ServerCharacter, ServerRules, ServerSkill } from '../../src/ports';
import { campaign } from '../domain/campaign/campaignFixtures';
import { skill } from '../domain/skill/skillFixtures';
import { aBook, aReflection } from '../fakes/books';
import { FixedClock } from '../fakes/FixedClock';
import { InMemoryBookRepository } from '../fakes/InMemoryBookRepository';
import { InMemoryCampaignRepository } from '../fakes/InMemoryCampaignRepository';
import { InMemoryRulesRepository } from '../fakes/InMemoryRulesRepository';
import { InMemorySkillRepository } from '../fakes/InMemorySkillRepository';
import { anUnlockedSkill, aServerCharacter, aServerSkill, aServerState } from '../fakes/serverGame';

const TODAY = '2026-11-12';

/** The note of a skill; whether it was earned is in the game. */
const note = (id: string): Skill => skill({ id, name: id, habiticaTag: `skill/${id}` });

function finished(title: string, written = true): Book {
	return aBook({ path: `03 - Areas/Bibliotheke/${title}.md`, title, status: 'completed', finished: '2026-11-01', reflection: aReflection(written ? ['about', 'kept', 'changes', 'connects'] : []) });
}

function completedCampaign(title: string): Campaign {
	return campaign({ path: `02 - Projects/${title}/README.md`, title, status: 'completed' });
}

interface World {
	/** `null`: this device has never heard of the game. */
	readonly character?: Partial<ServerCharacter> | null;
	readonly played?: Partial<ServerRules>;
	readonly earned?: readonly ServerSkill[];
	readonly notes?: readonly Skill[];
	readonly campaigns?: readonly Campaign[];
	readonly books?: readonly Book[];
	readonly rules?: RulesLoadResult;
}

function lastGame({ character = {}, earned = [], played = {} }: World): RememberedGame | null {
	if (character === null) return null;
	const { rules } = aServerState();
	return { state: aServerState({ character: aServerCharacter({ startedOn: '2026-10-01', ...character }), skills: earned, rules: { ...rules, ...played } }), readAt: new Date(0), ledger: null, purse: null, linked: null };
}

function deps(world: World = {}): LoadAvatarDeps {
	return {
		game: { last: () => lastGame(world) },
		skills: new InMemorySkillRepository(world.notes ?? (world.earned ?? []).map(({ id }) => note(id))),
		campaigns: new InMemoryCampaignRepository([], world.campaigns ?? []),
		books: new InMemoryBookRepository(world.books ?? []),
		rules: new InMemoryRulesRepository(world.rules),
		clock: new FixedClock(new Date('2026-11-12T15:00:00Z'), TODAY),
	};
}

const rulesNote = (overrides: Partial<typeof DEFAULT_RULES>): RulesLoadResult => ({ rules: { ...DEFAULT_RULES, ...overrides }, found: true, invalid: null });

/** A disciple: level 9, 42 days on the road, three earned skills of four, one campaign and five books finished. */
const DISCIPLE: World = {
	character: { level: 9, startedOn: '2026-10-01' },
	earned: [anUnlockedSkill('atleta'), anUnlockedSkill('cronista', { xp: 50 }), anUnlockedSkill('lector', { level: 2, xp: 150 }), aServerSkill('mayordomo', { todosDone: 9 })],
	campaigns: [completedCampaign('Kairos')],
	books: [finished('Uno'), finished('Dos'), finished('Tres'), finished('Cuatro'), finished('Cinco', false), aBook({ title: 'Seis', status: 'active' }), aBook({ title: 'Siete' })],
};

function rejecting<T extends object>(target: T, method: keyof T): T {
	return Object.assign(Object.create(target) as T, { [method]: () => Promise.reject(new Error('disk')) });
}

describe('LoadAvatar: the stage from the last game known and the notes (M11 S1)', () => {
	it('reads the level, the days since it started, the earned skills, the finished campaigns and books', async () => {
		const avatar = await new LoadAvatar(deps(DISCIPLE)).execute();

		expect(avatar).toEqual({
			stage: 'disciple',
			skills: [
				{ id: 'lector', level: 2, xp: 150 },
				{ id: 'cronista', level: 1, xp: 50 },
				{ id: 'atleta', level: 1, xp: 0 },
			],
		});
	});

	it('a book counts once finished, its reflection written or not; one being read or planned does not', async () => {
		const books = DISCIPLE.books?.filter((book) => book.title !== 'Uno');

		expect((await new LoadAvatar(deps({ ...DISCIPLE, books })).execute()).stage).toBe('apprentice');
	});

	it('a campaign counts once finished', async () => {
		expect((await new LoadAvatar(deps({ ...DISCIPLE, campaigns: [] })).execute()).stage).toBe('pilgrim');
	});

	it('a locked skill is not earned', async () => {
		const earned = DISCIPLE.earned?.map((entry) => (entry.id === 'atleta' ? aServerSkill('atleta') : entry));

		const avatar = await new LoadAvatar(deps({ ...DISCIPLE, earned })).execute();

		expect(avatar.stage).toBe('apprentice');
		expect(avatar.skills.map(({ id }) => id)).toEqual(['lector', 'cronista']);
	});

	it('a skill whose note is gone is not earned either', async () => {
		const notes = ['atleta', 'cronista', 'mayordomo'].map(note);

		expect((await new LoadAvatar(deps({ ...DISCIPLE, notes })).execute()).skills.map(({ id }) => id)).toEqual(['cronista', 'atleta']);
	});

	it('counts the days on the road from the first one to today', async () => {
		expect((await new LoadAvatar(deps({ character: { level: 3, startedOn: '2026-10-13' } })).execute()).stage).toBe('wayfarer');
		expect((await new LoadAvatar(deps({ character: { level: 3, startedOn: '2026-10-14' } })).execute()).stage).toBe('runner');
	});

	it('before anything is done there is no day on the road yet', async () => {
		expect((await new LoadAvatar(deps({ character: { level: 3, startedOn: null } })).execute()).stage).toBe('runner');
	});

	it('plays by the stages of Rules.md and the ranks of the game', async () => {
		const traveller: World = { ...DISCIPLE, character: { level: 11, startedOn: '2026-10-01' }, earned: ['atleta', 'cronista', 'lector', 'mayordomo'].map((id) => anUnlockedSkill(id)) };
		const ranked = traveller.earned?.map((entry, index) => (index < 2 ? { ...entry, rankIndex: 1 } : entry));

		expect((await new LoadAvatar(deps(traveller)).execute()).stage).toBe('disciple');
		expect((await new LoadAvatar(deps({ ...traveller, earned: ranked })).execute()).stage).toBe('traveller');
		expect((await new LoadAvatar(deps({ ...traveller, rules: rulesNote({ stages: { ...DEFAULT_RULES.stages, disciple: { ...DEFAULT_RULES.stages.disciple, books: 6 } } }) })).execute()).stage).toBe('apprentice');
	});
});

describe('LoadAvatar: the earned skills, highest first (M11 S1)', () => {
	it('by level, then by XP, then by id', async () => {
		const earned = [anUnlockedSkill('reposo', { xp: 60 }), anUnlockedSkill('atleta'), anUnlockedSkill('maestro', { level: 2, xp: 120 }), anUnlockedSkill('lector', { xp: 30 }), anUnlockedSkill('escriba', { xp: 30 })];

		const avatar = await new LoadAvatar(deps({ earned })).execute();

		expect(avatar.skills).toEqual([
			{ id: 'maestro', level: 2, xp: 120 },
			{ id: 'reposo', level: 1, xp: 60 },
			{ id: 'escriba', level: 1, xp: 30 },
			{ id: 'lector', level: 1, xp: 30 },
			{ id: 'atleta', level: 1, xp: 0 },
		]);
	});
});

describe('LoadAvatar: missing evidence (M11 S1)', () => {
	it('while this device has not heard of the game it is the runner carrying nothing', async () => {
		expect(await new LoadAvatar(deps({ ...DISCIPLE, character: null })).execute()).toEqual({ stage: 'runner', skills: [] });
	});

	it('each read answers for itself: one that fails counts as no evidence', async () => {
		const vault = deps(DISCIPLE);

		expect((await new LoadAvatar({ ...vault, books: rejecting(vault.books, 'list') }).execute()).stage).toBe('apprentice');
		expect((await new LoadAvatar({ ...vault, campaigns: rejecting(vault.campaigns, 'listCompleted') }).execute()).stage).toBe('pilgrim');
		expect(await new LoadAvatar({ ...vault, skills: rejecting(vault.skills, 'list') }).execute()).toEqual({ stage: 'wayfarer', skills: [] });
	});

	it('rules that cannot be read play by the defaults', async () => {
		const vault = deps(DISCIPLE);

		expect((await new LoadAvatar({ ...vault, rules: rejecting(vault.rules, 'load') }).execute()).stage).toBe('disciple');
	});

	it('never rejects: with no note readable it is what the level alone gives', async () => {
		const vault = deps(DISCIPLE);
		const blind: LoadAvatarDeps = {
			...vault,
			skills: rejecting(vault.skills, 'list'),
			campaigns: rejecting(vault.campaigns, 'listCompleted'),
			books: rejecting(vault.books, 'list'),
			rules: rejecting(vault.rules, 'load'),
		};

		await expect(new LoadAvatar(blind).execute()).resolves.toEqual({ stage: 'wayfarer', skills: [] });
	});
});

describe('LoadAvatar.read: the figure and the stage card from one read (stage-card S1)', () => {
	const worlds: readonly World[] = [
		DISCIPLE,
		{},
		{ ...DISCIPLE, campaigns: [] },
		{ ...DISCIPLE, character: null },
		{ ...DISCIPLE, rules: rulesNote({ stages: { ...DEFAULT_RULES.stages, disciple: { ...DEFAULT_RULES.stages.disciple, books: 6 } } }) },
	];

	it('gives the figure execute() gives, so the stage chosen is unchanged', async () => {
		for (const world of worlds) {
			const reading = await new LoadAvatar(deps(world)).read();

			expect(reading.avatar).toEqual(await new LoadAvatar(deps(world)).execute());
			expect(reading.stages?.stage ?? reading.avatar.stage).toBe(reading.avatar.stage);
		}
	});

	it('gives the card the evidence as the rules count it, with the total XP and the first day', async () => {
		const { stages } = await new LoadAvatar(deps({ ...DISCIPLE, character: { level: 9, xp: 4321, startedOn: '2026-10-01' } })).read();

		expect(stages).toMatchObject({ stage: 'disciple', evidence: { level: 9, days: 42, totalSkills: 4, campaigns: 1, books: 5 }, totalXp: 4321, gameStart: '2026-10-01' });
		expect(stages?.evidence.earned.map(({ rankIndex }) => rankIndex)).toEqual([0, 0, 0]);
	});

	it('lists every stage after the first, in order, with what it asks against that evidence, by the stages of Rules.md', async () => {
		const rules = rulesNote({ stages: { ...DEFAULT_RULES.stages, disciple: { ...DEFAULT_RULES.stages.disciple, books: 6 } } });
		const { stages } = await new LoadAvatar(deps({ ...DISCIPLE, rules })).read();

		expect(stages?.stage).toBe('apprentice');
		expect(stages?.steps.map(({ stage }) => stage)).toEqual(LATER_STAGE_IDS);
		expect(stages?.steps.find(({ stage }) => stage === 'disciple')?.requirements).toEqual(stageProgress(stages?.evidence ?? null, rules.rules.stages.disciple));
		expect(stages?.steps.find(({ stage }) => stage === 'disciple')?.requirements.at(-1)).toEqual({ id: 'books', value: 5, target: 6, share: 'count', rank: null, met: false });
	});

	it('counts the XP still needed for the level each stage asks, by the character curve that plays', async () => {
		const character = { level: 2, xp: 135, xpIntoLevel: 35, xpToNext: 283 };
		const xpLeft = async (played?: Partial<ServerRules>) => (await new LoadAvatar(deps({ character, played })).read()).stages?.steps.slice(0, 2).map((step) => step.xpLeft);

		// The wayfarer's level 3 is the plaque's own "Level 3 in 248 XP"; the pilgrim's level 5 adds levels 3 and 4 of the curve.
		expect(await xpLeft()).toEqual([248, 248 + 520 + 800]);
		expect(await xpLeft({ characterCurve: { base: 10, exponent: 1 } })).toEqual([248, 248 + 30 + 40]);
	});

	it('needs no XP for a level already reached', async () => {
		const { stages } = await new LoadAvatar(deps(DISCIPLE)).read();

		expect(stages?.steps.slice(0, 4).map(({ xpLeft }) => xpLeft)).toEqual([0, 0, 0, 0]);
	});

	it('answers at once for a level far beyond reach', async () => {
		const stages = { ...DEFAULT_RULES.stages, wayfarer: { ...DEFAULT_RULES.stages.wayfarer, level: 1_000_000_000 } };
		const { stages: card } = await new LoadAvatar(deps({ played: { characterCurve: { base: 1, exponent: 0.001 } }, rules: rulesNote({ stages }) })).read();

		expect(card?.steps[0]?.xpLeft).toBeGreaterThan(0);
		expect(Number.isFinite(card?.steps[0]?.xpLeft)).toBe(true);
	});

	it('has no card while this device has not heard of the game', async () => {
		expect((await new LoadAvatar(deps({ ...DISCIPLE, character: null })).read()).stages).toBeNull();
	});
});
