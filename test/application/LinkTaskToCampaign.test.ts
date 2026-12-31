import { describe, expect, it } from 'vitest';
import { LinkTaskToCampaign } from '../../src/application/LinkTaskToCampaign';
import { GameServerError } from '../../src/ports';
import { campaign, task } from '../domain/campaign/campaignFixtures';
import { InMemoryCampaignRepository } from '../fakes/InMemoryCampaignRepository';
import { aTaskSender, taskId } from '../fakes/serverGame';

const PATH = '02 - Projects/Kairos/README.md';
const noteLink = (path: string): string => `link:${path}`;

function setup(tasks = [task('Write tests', null), task('Ship', null)], overrides = {}, deletedIds: readonly string[] = []) {
	const repository = new InMemoryCampaignRepository([campaign({ path: PATH, title: 'Kairos', tasks, ...overrides })]);
	const { server, send } = aTaskSender();
	const deleted = (habiticaId: string): boolean => deletedIds.includes(habiticaId);
	const link = new LinkTaskToCampaign({ repository, send, noteLink, deleted });
	return { repository, server, link };
}

const habiticaIds = async (repository: InMemoryCampaignRepository): Promise<(string | null)[]> =>
	(await repository.listActive())[0]?.tasks.map((item) => item.habiticaId) ?? [];

describe('LinkTaskToCampaign', () => {
	it('creates the to-do and writes its id back into the task', async () => {
		const { repository, server, link } = setup();

		const outcome = await link.execute(PATH, 'Write tests');

		expect(outcome).toEqual({ kind: 'linked', habiticaId: taskId(1) });
		expect(server.created).toEqual([{ kind: 'todo', id: taskId(1), title: 'Write tests', notes: `Dromos · Kairos\nlink:${PATH}`, tags: [], checklist: [] }]);
		expect(await habiticaIds(repository)).toEqual([taskId(1), null]);
	});

	it('creates the to-do only once: repeating the click does not duplicate it', async () => {
		const { repository, server, link } = setup();

		await link.execute(PATH, 'Write tests');
		const second = await link.execute(PATH, 'Write tests');

		expect(second).toEqual({ kind: 'already-linked' });
		expect(server.created).toHaveLength(1);
		expect(await habiticaIds(repository)).toEqual([taskId(1), null]);
	});

	it('shares one creation between two clicks that arrive together', async () => {
		const { server, link } = setup();

		const [first, second] = await Promise.all([link.execute(PATH, 'Write tests'), link.execute(PATH, 'Write tests')]);

		expect(server.created).toHaveLength(1);
		expect(first).toEqual(second);
	});

	it('does not create anything for a task that already has a habiticaId', async () => {
		const { server, link } = setup([task('Sent', null, { habiticaId: 'existing' })]);

		expect(await link.execute(PATH, 'Sent')).toEqual({ kind: 'already-linked' });
		expect(server.created).toHaveLength(0);
	});

	it('refuses research: Dromos never writes there', async () => {
		const { server, link } = setup([task('Session', 's1')], { kind: 'research' });

		expect(await link.execute(PATH, 'Session')).toEqual({ kind: 'not-a-project' });
		expect(server.created).toHaveLength(0);
	});

	it('answers not-found for an unknown campaign or task, without creating anything', async () => {
		const { server, link } = setup();

		expect(await link.execute('other/README.md', 'Write tests')).toEqual({ kind: 'not-found' });
		expect(await link.execute(PATH, 'Nope')).toEqual({ kind: 'not-found' });
		expect(server.created).toHaveLength(0);
	});

	it('says why the server failed and writes nothing', async () => {
		const { repository, server, link } = setup();
		server.failure = new GameServerError('offline');

		expect(await link.execute(PATH, 'Write tests')).toEqual({ kind: 'failed', status: { kind: 'offline' } });
		expect(await habiticaIds(repository)).toEqual([null, null]);
	});

	it('keeps the created id in the outcome when writing it back fails', async () => {
		const { repository, link } = setup();
		repository.linkHabiticaId = () => Promise.reject(new Error('disk full'));

		expect(await link.execute(PATH, 'Write tests')).toEqual({ kind: 'write-failed', habiticaId: taskId(1) });
	});

	it('tells the user about the duplicate when the note was linked in the meantime', async () => {
		const { repository, server, link } = setup();
		repository.linkHabiticaId = () => Promise.resolve('already-linked');

		expect(await link.execute(PATH, 'Write tests')).toEqual({ kind: 'duplicate', habiticaId: taskId(1) });
		expect(server.created).toHaveLength(1);
	});

	it('can be retried after a failure', async () => {
		const { server, link } = setup();
		server.failure = new GameServerError('offline');
		await link.execute(PATH, 'Write tests');
		server.failure = null;

		expect((await link.execute(PATH, 'Write tests')).kind).toBe('linked');
	});
});

describe('LinkTaskToCampaign: skill tags (S14)', () => {
	it('puts the skill tags of the campaign on the to-do it creates', async () => {
		const { server, link } = setup([task('Write tests', null)], { skills: ['desarrollador', 'estudiante'] });

		await link.execute(PATH, 'Write tests');

		expect(server.created[0]?.tags).toEqual(['skill/desarrollador', 'skill/estudiante']);
	});

	it('uses the skills of the task when it declares its own', async () => {
		const { server, link } = setup([task('Design', null, { skills: ['diseñador'] })], { skills: ['desarrollador'] });

		await link.execute(PATH, 'Design');

		expect(server.created[0]?.tags).toEqual(['skill/diseñador']);
	});
});

describe('LinkTaskToCampaign.resend: "Enviar de nuevo" on a task (ADR-021)', () => {
	const OLD = '3f2a1c8e-0000-4000-8000-0000000000aa';
	const NEW = taskId(1);

	it('creates the to-do again as a first send does, tagged with its skills, and replaces its id', async () => {
		const { repository, server, link } = setup([task('Write tests', null, { habiticaId: OLD, skills: ['desarrollador'] }), task('Ship', null)], {}, [OLD]);

		expect(await link.resend(PATH, 'Write tests')).toEqual({ kind: 'linked', habiticaId: NEW });
		expect(server.created).toEqual([{ kind: 'todo', id: NEW, title: 'Write tests', notes: `Dromos · Kairos\nlink:${PATH}`, tags: ['skill/desarrollador'], checklist: [] }]);
		expect(await habiticaIds(repository)).toEqual([NEW, null]);
	});

	it('refuses, and creates nothing, for a task the server did not say is deleted, or one the note changed', async () => {
		const notDeleted = setup([task('Write tests', null, { habiticaId: OLD })]);
		expect(await notDeleted.link.resend(PATH, 'Write tests')).toEqual({ kind: 'changed', habiticaId: null });

		const edited = setup([task('Write tests', null, { habiticaId: 'by-hand' })], {}, [OLD]);
		expect(await edited.link.resend(PATH, 'Write tests')).toEqual({ kind: 'changed', habiticaId: null });

		expect([...notDeleted.server.created, ...edited.server.created]).toEqual([]);
		expect(await habiticaIds(notDeleted.repository)).toEqual([OLD]);
		expect(await habiticaIds(edited.repository)).toEqual(['by-hand']);
	});

	it('changes nothing in the note when the server fails to create it again', async () => {
		const { repository, server, link } = setup([task('Write tests', null, { habiticaId: OLD })], {}, [OLD]);
		server.failure = new GameServerError('offline');

		expect(await link.resend(PATH, 'Write tests')).toEqual({ kind: 'failed', status: { kind: 'offline' } });
		expect(await habiticaIds(repository)).toEqual([OLD]);
	});

	it('says the note changed, with the new id, when it changed while the to-do was being created', async () => {
		const { repository, link } = setup([task('Write tests', null, { habiticaId: OLD })], {}, [OLD]);
		repository.relinkHabiticaId = () => Promise.resolve('changed');

		expect(await link.resend(PATH, 'Write tests')).toEqual({ kind: 'changed', habiticaId: NEW });
	});

	it('refuses research and answers not-found for an unknown task', async () => {
		const { link } = setup([task('Write tests', null, { habiticaId: OLD })], {}, [OLD]);

		expect(await link.resend(PATH, 'Nope')).toEqual({ kind: 'not-found' });
		expect((await setup([task('Write tests', null, { habiticaId: OLD })], { kind: 'research' }, [OLD]).link.resend(PATH, 'Write tests')).kind).toBe('not-a-project');
	});

	it('a first send still never creates again a task that has an id, deleted or not', async () => {
		const { server, link } = setup([task('Write tests', null, { habiticaId: OLD })], {}, [OLD]);

		expect(await link.execute(PATH, 'Write tests')).toEqual({ kind: 'already-linked' });
		expect(server.created).toEqual([]);
	});
});
