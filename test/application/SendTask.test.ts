import { describe, expect, it } from 'vitest';
import type { TaskToSend } from '../../src/application';
import { GameServerError } from '../../src/ports';
import { aTaskSender, taskId } from '../fakes/serverGame';

const TODO: TaskToSend = { title: 'Write tests', notes: 'link', skills: ['dev'], checklist: ['One', 'Two'], repeat: null };
const DAILY: TaskToSend = { ...TODO, repeat: ['mon', 'sun'] };
const linked = () => Promise.resolve('linked' as const);
const notWritten = () => Promise.reject(new Error('disk full'));

describe('SendTask: an id chosen here (H3 S10)', () => {
	it('creates a to-do or a daily, with its skills as tags and the days of the server', async () => {
		const { server, send } = aTaskSender();

		expect(await send.link('Kairos', TODO, linked)).toEqual({ kind: 'linked', habiticaId: taskId(1) });
		expect(await send.link('Salto', DAILY, linked)).toEqual({ kind: 'linked', habiticaId: taskId(2) });

		const sent = { title: 'Write tests', notes: 'link', tags: ['skill/dev'], checklist: [{ title: 'One' }, { title: 'Two' }] };
		expect(server.created).toEqual([
			{ ...sent, kind: 'todo', id: taskId(1) },
			{ ...sent, kind: 'daily', id: taskId(2), weekdays: [1, 0] },
		]);
	});

	it('finds the same task when what was sent arrived and its answer did not', async () => {
		const { server, send } = aTaskSender();
		server.losesAnswers = true;
		expect(await send.link('Kairos', TODO, linked)).toEqual({ kind: 'failed', status: { kind: 'offline' } });
		server.losesAnswers = false;

		expect(await send.link('Kairos', TODO, linked)).toEqual({ kind: 'linked', habiticaId: taskId(1) });
		expect(server.created).toHaveLength(1);
	});

	it('finds the same task when its id could not be written in the note', async () => {
		const { server, send } = aTaskSender();
		expect(await send.link('Kairos', TODO, notWritten)).toEqual({ kind: 'write-failed', habiticaId: taskId(1) });

		expect(await send.link('Kairos', TODO, linked)).toEqual({ kind: 'linked', habiticaId: taskId(1) });
		expect(server.created).toHaveLength(1);
	});

	it('gives another id once the note has it, to another task and to a daily of the same name', async () => {
		const { server, send } = aTaskSender();
		await send.link('Kairos', TODO, notWritten);
		await send.link('Kairos', DAILY, notWritten);
		await send.link('Salto', TODO, notWritten);
		await send.link('Kairos', TODO, linked);
		await send.link('Kairos', TODO, linked);

		expect(server.created.map(({ kind, id }) => [kind, id])).toEqual([
			['todo', taskId(1)],
			['daily', taskId(2)],
			['todo', taskId(3)],
			['todo', taskId(4)],
		]);
	});

	it('sends a deleted task again with another id than the one it replaces', async () => {
		const { server, send } = aTaskSender();
		await send.link('Kairos', TODO, notWritten);

		expect(await send.relink('Kairos', taskId(1), TODO, () => Promise.resolve('relinked'))).toEqual({ kind: 'linked', habiticaId: taskId(2) });
		expect(await send.relink('Kairos', taskId(2), TODO, () => Promise.resolve('changed'))).toEqual({ kind: 'changed', habiticaId: taskId(3) });
		expect(server.created).toHaveLength(3);
	});

	it('writes nothing when the server refuses it, for another reason than its id', async () => {
		const { server, send } = aTaskSender();
		server.failure = new GameServerError('conflict', { reason: 'alias_taken' });
		let written = 0;

		expect(await send.link('Kairos', TODO, () => ((written += 1), linked()))).toEqual({ kind: 'failed', status: { kind: 'error' } });
		expect(written).toBe(0);
	});

	it('forgets the game this device knew, before the note is written and also when it failed', async () => {
		const { server, send, changes } = aTaskSender();
		let before = 0;
		await send.link('Kairos', TODO, () => ((before = changes.count), linked()));
		expect(before).toBe(1);
		server.failure = new GameServerError('offline');
		await send.link('Kairos', TODO, linked);
		expect(changes.count).toBe(2);
	});
});
