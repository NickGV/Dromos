import { describe, expect, it } from 'vitest';
import { LinkHabitToCampaign } from '../../src/application/LinkHabitToCampaign';
import { GameServerError } from '../../src/ports';
import { campaign, habit } from '../domain/campaign/campaignFixtures';
import { InMemoryCampaignRepository } from '../fakes/InMemoryCampaignRepository';
import { aTaskSender, taskId } from '../fakes/serverGame';

const PATH = '02 - Projects/Salto/README.md';
const noteLink = (path: string): string => `link:${path}`;
const DAILY_ID = taskId(1);
const EVERY_DAY = [1, 2, 3, 4, 5, 6, 0];

function setup(habits = [habit('Stretch'), habit('Sleep')], overrides = {}, deletedIds: readonly string[] = []) {
	const repository = new InMemoryCampaignRepository([campaign({ path: PATH, title: 'Salto', habits, ...overrides })]);
	const { server, send } = aTaskSender();
	const deleted = (habiticaId: string): boolean => deletedIds.includes(habiticaId);
	return { repository, server, link: new LinkHabitToCampaign({ repository, send, noteLink, deleted }) };
}

const habiticaIds = async (repository: InMemoryCampaignRepository): Promise<(string | null)[]> =>
	(await repository.listActive())[0]?.habits.map((item) => item.habiticaId) ?? [];

describe('LinkHabitToCampaign', () => {
	it('creates the daily on the server and writes its id back into the habit', async () => {
		const { repository, server, link } = setup();

		const outcome = await link.execute(PATH, 'Stretch');

		expect(outcome).toEqual({ kind: 'linked', habiticaId: DAILY_ID });
		// Every day is spelled out, from Monday (ADR-021).
		expect(server.created).toEqual([{ kind: 'daily', id: DAILY_ID, title: 'Stretch', notes: `Dromos · Salto\nlink:${PATH}`, tags: [], checklist: [], weekdays: EVERY_DAY }]);
		expect(await habiticaIds(repository)).toEqual([DAILY_ID, null]);
	});

	it('creates the daily only once: repeating the click does not duplicate it', async () => {
		const { server, link } = setup();

		await link.execute(PATH, 'Stretch');

		expect(await link.execute(PATH, 'Stretch')).toEqual({ kind: 'already-linked' });
		expect(server.created).toHaveLength(1);
	});

	it('shares one creation between two clicks that arrive together', async () => {
		const { server, link } = setup();

		const [first, second] = await Promise.all([link.execute(PATH, 'Stretch'), link.execute(PATH, 'Stretch')]);

		expect(server.created).toHaveLength(1);
		expect(first).toEqual(second);
	});

	it('answers not-found for an unknown campaign or habit and refuses research', async () => {
		const { server, link } = setup();

		expect(await link.execute('other.md', 'Stretch')).toEqual({ kind: 'not-found' });
		expect(await link.execute(PATH, 'Nope')).toEqual({ kind: 'not-found' });
		expect((await setup([habit('Read')], { kind: 'research' }).link.execute(PATH, 'Read')).kind).toBe('not-a-project');
		expect(server.created).toEqual([]);
	});

	it('puts the skill tags on the daily: the habit skills, else the campaign ones', async () => {
		const own = setup([habit('Stretch', { skills: ['cuidador'] })], { skills: ['atleta'] });
		await own.link.execute(PATH, 'Stretch');
		expect(own.server.created[0]?.tags).toEqual(['skill/cuidador']);

		const inherited = setup([habit('Stretch')], { skills: ['atleta', 'cuidador'] });
		await inherited.link.execute(PATH, 'Stretch');
		expect(inherited.server.created[0]?.tags).toEqual(['skill/atleta', 'skill/cuidador']);

		const none = setup();
		await none.link.execute(PATH, 'Stretch');
		expect(none.server.created[0]?.tags).toEqual([]);
	});

	it('says why the server failed and leaves the habit unsent', async () => {
		const { repository, server, link } = setup();
		server.failure = new GameServerError('rate-limited', { retryAfterSeconds: 9 });

		expect(await link.execute(PATH, 'Stretch')).toEqual({ kind: 'failed', status: { kind: 'rate-limited', retryAfterSeconds: 9 } });
		expect(await habiticaIds(repository)).toEqual([null, null]);
	});

	it('says write-failed when the daily exists but its id could not be written', async () => {
		const { repository, link } = setup();
		repository.linkHabitHabiticaId = () => Promise.reject(new Error('disk'));

		expect(await link.execute(PATH, 'Stretch')).toEqual({ kind: 'write-failed', habiticaId: DAILY_ID });
	});

	it('says duplicate when the habit was linked meanwhile', async () => {
		const { repository, link } = setup();
		repository.linkHabitHabiticaId = () => Promise.resolve('already-linked');

		expect(await link.execute(PATH, 'Stretch')).toEqual({ kind: 'duplicate', habiticaId: DAILY_ID });
	});

	it('sends the daily with its repeat days and its checklist (ADR-021)', async () => {
		const { server, link } = setup([habit('Fuerza para la espalda', { repeat: ['mon', 'wed', 'fri'], checklist: ['Plancha', 'Puente'] })]);

		await link.execute(PATH, 'Fuerza para la espalda');

		expect(server.created).toEqual([
			{ kind: 'daily', id: DAILY_ID, title: 'Fuerza para la espalda', notes: `Dromos · Salto\nlink:${PATH}`, tags: [], checklist: [{ title: 'Plancha' }, { title: 'Puente' }], weekdays: [1, 3, 5] },
		]);
	});

	it('sends a routine with no streak target like any daily: its target never reaches the server', async () => {
		const { server, link } = setup([habit('Rutina de noche', { days: null })]);

		expect(await link.execute(PATH, 'Rutina de noche')).toEqual({ kind: 'linked', habiticaId: DAILY_ID });
		expect(server.created).toEqual([{ kind: 'daily', id: DAILY_ID, title: 'Rutina de noche', notes: `Dromos · Salto\nlink:${PATH}`, tags: [], checklist: [], weekdays: EVERY_DAY }]);
	});
});

describe('LinkHabitToCampaign.resend: "Enviar de nuevo" (ADR-021)', () => {
	const OLD = '3f2a1c8e-0000-4000-8000-0000000000aa';
	const caminar = () => [habit('Caminar', { habiticaId: OLD, repeat: ['mon', 'tue', 'wed', 'thu', 'fri'], checklist: ['Zapatillas'], skills: ['atleta'] }), habit('Dormir')];

	it('creates the daily the server said is deleted again, with its days and checklist, and replaces its id', async () => {
		const { repository, server, link } = setup(caminar(), {}, [OLD]);

		expect(await link.resend(PATH, 'Caminar')).toEqual({ kind: 'linked', habiticaId: DAILY_ID });
		expect(server.created).toEqual([
			{ kind: 'daily', id: DAILY_ID, title: 'Caminar', notes: `Dromos · Salto\nlink:${PATH}`, tags: ['skill/atleta'], checklist: [{ title: 'Zapatillas' }], weekdays: [1, 2, 3, 4, 5] },
		]);
		expect(await habiticaIds(repository)).toEqual([DAILY_ID, null]);
	});

	it('refuses, and creates nothing, for a habit whose id the server did not say is deleted', async () => {
		const { repository, server, link } = setup(caminar(), {}, []);

		expect(await link.resend(PATH, 'Caminar')).toEqual({ kind: 'changed', habiticaId: null });
		expect(server.created).toEqual([]);
		expect(await habiticaIds(repository)).toEqual([OLD, null]);
	});

	it('refuses, and creates nothing, when the note no longer holds the deleted id', async () => {
		const { repository, server, link } = setup([habit('Caminar', { habiticaId: 'new-by-hand' })], {}, [OLD]);

		expect(await link.resend(PATH, 'Caminar')).toEqual({ kind: 'changed', habiticaId: null });
		expect(server.created).toEqual([]);
		expect(await habiticaIds(repository)).toEqual(['new-by-hand']);
	});

	it('changes nothing in the note when the server fails to create it again', async () => {
		const { repository, server, link } = setup(caminar(), {}, [OLD]);
		server.failure = new GameServerError('rate-limited', { retryAfterSeconds: 30 });

		expect(await link.resend(PATH, 'Caminar')).toEqual({ kind: 'failed', status: { kind: 'rate-limited', retryAfterSeconds: 30 } });
		expect(await habiticaIds(repository)).toEqual([OLD, null]);
	});

	it('says the note changed, with the new id, when it changed while the daily was being created', async () => {
		const { repository, link } = setup(caminar(), {}, [OLD]);
		repository.relinkHabitHabiticaId = () => Promise.resolve('changed');

		expect(await link.resend(PATH, 'Caminar')).toEqual({ kind: 'changed', habiticaId: DAILY_ID });
	});

	it('says write-failed with the new id when the note could not be saved', async () => {
		const { repository, link } = setup(caminar(), {}, [OLD]);
		repository.relinkHabitHabiticaId = () => Promise.reject(new Error('disk'));

		expect(await link.resend(PATH, 'Caminar')).toEqual({ kind: 'write-failed', habiticaId: DAILY_ID });
	});

	it('shares one creation between two clicks that arrive together', async () => {
		const { server, link } = setup(caminar(), {}, [OLD]);

		const [first, second] = await Promise.all([link.resend(PATH, 'Caminar'), link.resend(PATH, 'Caminar')]);

		expect(server.created).toHaveLength(1);
		expect(first).toEqual(second);
	});

	it('answers not-found for an unknown campaign or habit, and refuses research', async () => {
		const { link } = setup(caminar(), {}, [OLD]);

		expect(await link.resend('other.md', 'Caminar')).toEqual({ kind: 'not-found' });
		expect(await link.resend(PATH, 'Nope')).toEqual({ kind: 'not-found' });
		expect((await setup(caminar(), { kind: 'research' }, [OLD]).link.resend(PATH, 'Caminar')).kind).toBe('not-a-project');
	});

	it('a first send still never creates again a habit that has an id, deleted or not', async () => {
		const { server, link } = setup(caminar(), {}, [OLD]);

		expect(await link.execute(PATH, 'Caminar')).toEqual({ kind: 'already-linked' });
		expect(server.created).toEqual([]);
	});
});
