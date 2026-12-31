import { describe, expect, it } from 'vitest';
import { LinkHabitToArea } from '../../src/application/LinkHabitToArea';
import type { CampaignHabit } from '../../src/domain';
import { GameServerError } from '../../src/ports';
import { area, habit } from '../domain/campaign/campaignFixtures';
import { InMemoryAreaRepository } from '../fakes/InMemoryAreaRepository';
import { aTaskSender, taskId } from '../fakes/serverGame';

const PATH = '03 - Areas/Bibliotheke/Archeion - Bibliotheke.md';
const noteLink = (path: string): string => `link:${path}`;
const DAILY_ID = taskId(1);
const EVERY_DAY = [1, 2, 3, 4, 5, 6, 0];

function setup(habits: CampaignHabit[] = [habit('Leer 10 minutos'), habit('Releer notas')], overrides = {}, deletedIds: readonly string[] = []) {
	const repository = new InMemoryAreaRepository([area({ path: PATH, title: 'Archeion - Bibliotheke', habits, ...overrides })]);
	const { server, send } = aTaskSender();
	const deleted = (habiticaId: string): boolean => deletedIds.includes(habiticaId);
	return { repository, server, link: new LinkHabitToArea({ repository, send, noteLink, deleted }) };
}

const habiticaIds = async (repository: InMemoryAreaRepository): Promise<(string | null)[]> =>
	(await repository.listAreas())[0]?.habits.map((item) => item.habiticaId) ?? [];

describe('LinkHabitToArea (ADR-017)', () => {
	it('creates the daily on the server, tagged with the area skills, and writes its id back into the habit', async () => {
		const { repository, server, link } = setup();

		const outcome = await link.execute(PATH, 'Leer 10 minutos');

		expect(outcome).toEqual({ kind: 'linked', habiticaId: DAILY_ID });
		expect(server.created).toEqual([{ kind: 'daily', id: DAILY_ID, title: 'Leer 10 minutos', notes: `Dromos · Archeion - Bibliotheke\nlink:${PATH}`, tags: ['skill/lector'], checklist: [], weekdays: EVERY_DAY }]);
		expect(await habiticaIds(repository)).toEqual([DAILY_ID, null]);
	});

	it('puts the habit skills on the daily when it has its own, else the area ones, and none when neither has', async () => {
		const own = setup([habit('Leer 10 minutos', { skills: ['escritor'] })]);
		await own.link.execute(PATH, 'Leer 10 minutos');
		expect(own.server.created[0]?.tags).toEqual(['skill/escritor']);

		const bible = setup([habit('Leer la Biblia', { skills: ['lector'] })], { title: 'Archeion - Bible', skills: ['teologo'] });
		await bible.link.execute(PATH, 'Leer la Biblia');
		expect(bible.server.created[0]).toMatchObject({ title: 'Leer la Biblia', notes: `Dromos · Archeion - Bible\nlink:${PATH}`, tags: ['skill/lector'] });

		const none = setup([habit('Leer 10 minutos')], { skills: [] });
		await none.link.execute(PATH, 'Leer 10 minutos');
		expect(none.server.created[0]?.tags).toEqual([]);
	});

	it('creates the daily only once: repeating the click finds it linked', async () => {
		const { server, link } = setup();

		await link.execute(PATH, 'Leer 10 minutos');

		expect(await link.execute(PATH, 'Leer 10 minutos')).toEqual({ kind: 'already-linked' });
		expect(server.created).toHaveLength(1);
	});

	it('shares one creation between two clicks that arrive together', async () => {
		const { server, link } = setup();

		const [first, second] = await Promise.all([link.execute(PATH, 'Leer 10 minutos'), link.execute(PATH, 'Leer 10 minutos')]);

		expect(server.created).toHaveLength(1);
		expect(first).toEqual(second);
	});

	it('answers not-found for an unknown area or habit, and creates nothing', async () => {
		const { server, link } = setup();

		expect(await link.execute('other.md', 'Leer 10 minutos')).toEqual({ kind: 'not-found' });
		expect(await link.execute(PATH, 'Nope')).toEqual({ kind: 'not-found' });
		expect(server.created).toEqual([]);
	});

	it('says why the server failed and leaves the habit unsent', async () => {
		const { repository, server, link } = setup();
		server.failure = new GameServerError('unauthorized');

		expect(await link.execute(PATH, 'Leer 10 minutos')).toEqual({ kind: 'failed', status: { kind: 'unauthorized' } });
		expect(await habiticaIds(repository)).toEqual([null, null]);
	});

	it('says write-failed when the daily exists but its id could not be written, and duplicate when it was linked meanwhile', async () => {
		const failing = setup();
		failing.repository.linkHabitHabiticaId = () => Promise.reject(new Error('disk'));
		expect(await failing.link.execute(PATH, 'Leer 10 minutos')).toEqual({ kind: 'write-failed', habiticaId: DAILY_ID });

		const raced = setup();
		raced.repository.linkHabitHabiticaId = () => Promise.resolve('already-linked');
		expect(await raced.link.execute(PATH, 'Leer 10 minutos')).toEqual({ kind: 'duplicate', habiticaId: DAILY_ID });
	});

	it('sends an area daily with its repeat days and its checklist, as a campaign daily (ADR-021)', async () => {
		const { server, link } = setup([habit('Leer 10 minutos', { repeat: ['sat', 'sun'], checklist: ['Elegir libro'] })]);

		await link.execute(PATH, 'Leer 10 minutos');

		expect(server.created[0]).toMatchObject({ weekdays: [6, 0], checklist: [{ title: 'Elegir libro' }] });
	});
});

describe('LinkHabitToArea.resend: "Enviar de nuevo" on an area daily (ADR-021)', () => {
	const OLD = '3f2a1c8e-0000-4000-8000-0000000000aa';

	it('creates the daily again and replaces its id in the archeion', async () => {
		const { repository, server, link } = setup([habit('Leer 10 minutos', { habiticaId: OLD, repeat: ['sat', 'sun'] })], {}, [OLD]);

		expect(await link.resend(PATH, 'Leer 10 minutos')).toEqual({ kind: 'linked', habiticaId: DAILY_ID });
		expect(server.created[0]).toMatchObject({ title: 'Leer 10 minutos', weekdays: [6, 0] });
		expect(await habiticaIds(repository)).toEqual([DAILY_ID]);
	});

	it('refuses, and creates nothing, unless the server said the id is deleted', async () => {
		const { repository, server, link } = setup([habit('Leer 10 minutos', { habiticaId: OLD })]);

		expect(await link.resend(PATH, 'Leer 10 minutos')).toEqual({ kind: 'changed', habiticaId: null });
		expect(server.created).toEqual([]);
		expect(await habiticaIds(repository)).toEqual([OLD]);
	});

	it('answers not-found for an unknown area or habit', async () => {
		const { link } = setup([habit('Leer 10 minutos', { habiticaId: OLD })], {}, [OLD]);

		expect(await link.resend('other.md', 'Leer 10 minutos')).toEqual({ kind: 'not-found' });
		expect(await link.resend(PATH, 'Nope')).toEqual({ kind: 'not-found' });
	});
});
