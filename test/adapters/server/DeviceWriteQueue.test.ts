import { describe, expect, it } from 'vitest';
import { DeviceWriteQueue } from '../../../src/adapters/server/DeviceWriteQueue';
import type { TaskWrite, WaitingWrite } from '../../../src/ports';
import { InMemoryDeviceStore } from '../../fakes/InMemoryDeviceStore';

const WRITES: readonly TaskWrite[] = [
	{ kind: 'complete', taskId: 'd1', day: '2026-11-10' },
	{ kind: 'undo', taskId: 't1', day: 'today' },
	{ kind: 'up', taskId: 'h1', day: '2026-11-10' },
	{ kind: 'untick', taskId: 't1', itemId: 'a' },
	{ kind: 'create', task: { id: 'n1', kind: 'todo', title: 'Run', notes: '', tags: ['skill/atleta'], checklist: [{ id: 'x', title: 'Shoes' }], difficulty: 'hard', dueOn: '2026-11-12' } },
	{ kind: 'create', task: { id: 'n2', kind: 'daily', title: 'Read', notes: 'At night', tags: [], checklist: [], weekdays: [0, 6] } },
	{ kind: 'create', task: { id: 'n3', kind: 'habit', title: 'Water', notes: '', tags: [], up: true, down: false } },
	{ kind: 'edit', taskId: 't1', changes: { title: 'Call', dueOn: null } },
	{ kind: 'edit', taskId: 'd1', changes: { notes: '', tags: [], difficulty: 'easy', weekdays: [1], checklist: [{ id: 'a', title: 'One' }, { title: 'New' }], up: false, down: true } },
	{ kind: 'delete', taskId: 't1' },
];
const entry = (key: string, account = 'me', write: TaskWrite = { kind: 'delete', taskId: 't1' }): WaitingWrite => ({ account, key, title: `Task ${key}`, write });
const keys = (queue: DeviceWriteQueue, account = 'me') => queue.waiting(account).map(({ key }) => key);

describe('DeviceWriteQueue (H3 S13)', () => {
	it('gives back on the next start every kind of write as it was, in order', () => {
		const store = new InMemoryDeviceStore();
		const entries = WRITES.map((write, index) => entry(`k${index}`, 'me', write));
		for (const each of entries) new DeviceWriteQueue(store).add(each);
		store.write('server-writes', JSON.parse(JSON.stringify(store.read('server-writes'))));

		expect(new DeviceWriteQueue(store).waiting('me')).toEqual(entries);
	});

	it('changes and removes one and leaves the rest where they were', () => {
		const queue = new DeviceWriteQueue(new InMemoryDeviceStore());
		for (const key of ['a', 'b', 'c']) queue.add(entry(key));

		queue.replace('b', entry('b2'));
		queue.remove('a');
		queue.remove('gone');

		expect(keys(queue)).toEqual(['b2', 'c']);
	});

	it('does not write over what another one added meanwhile, as the plugin does when it is reloaded', () => {
		const store = new InMemoryDeviceStore();
		const [old, fresh] = [new DeviceWriteQueue(store), new DeviceWriteQueue(store)];
		old.add(entry('a'));
		fresh.add(entry('b'));

		old.remove('a');

		expect(keys(fresh)).toEqual(['b']);
	});

	it('keeps what the server did until the game that holds it is remembered', () => {
		const store = new InMemoryDeviceStore();
		const queue = new DeviceWriteQueue(store);
		for (const key of ['a', 'b', 'c']) queue.add(entry(key));
		queue.add(entry('x', 'someone'));

		queue.settle('a', 7);
		queue.settle('b', 9);
		queue.settle('x', 3);
		queue.settle('gone', 12);

		const fresh = new DeviceWriteQueue(store);
		expect([keys(fresh), fresh.done('me').map(({ version }) => version)]).toEqual([['c'], [7, 9]]);
		expect(fresh.done('me')[0]).toEqual({ account: 'me', write: { kind: 'delete', taskId: 't1' }, version: 7 });
		fresh.forget('me', 7);
		expect([fresh.done('me').map(({ version }) => version), fresh.done('someone').map(({ version }) => version)]).toEqual([[9], [3]]);
	});

	it('forgets what was done in a game that is not there any more: its versions only go up', () => {
		const queue = new DeviceWriteQueue(new InMemoryDeviceStore());
		queue.add(entry('a'));
		queue.add(entry('b'));
		queue.settle('a', 900);

		queue.settle('b', 12);

		expect(queue.done('me').map(({ version }) => version)).toEqual([12]);
	});

	it('keeps each account its own', () => {
		const queue = new DeviceWriteQueue(new InMemoryDeviceStore());
		queue.add(entry('a'));
		queue.add(entry('b', 'someone'));
		queue.refuse({ account: 'me', title: 'Read', reason: 'day-closed' });

		expect([keys(queue), keys(queue, 'someone')]).toEqual([['a'], ['b']]);
		expect(queue.takeRefused('someone')).toEqual([]);
		expect(queue.takeRefused('me')).toEqual([{ account: 'me', title: 'Read', reason: 'day-closed' }]);
		expect(queue.takeRefused('me')).toEqual([]);
		expect(keys(queue)).toEqual(['a']);
	});

	it.each([null, 'text', {}, { waiting: 'gone', refused: 7, done: {} }])('has nothing when the device kept %j', (kept) => {
		const queue = new DeviceWriteQueue(new InMemoryDeviceStore({ 'server-writes': kept }));

		expect([queue.waiting('me'), queue.done('me'), queue.takeRefused('me')]).toEqual([[], [], []]);
	});

	it('leaves out only the ones it cannot read', () => {
		const good = entry('good');
		const waiting = [{ ...good, write: { kind: 'dance', taskId: 't1' } }, { ...good, write: { kind: 'complete', taskId: 't1' } }, { ...good, key: 7 }, good, { ...good, write: { kind: 'edit', taskId: 't1', changes: { weekdays: ['mon'] } } }];

		expect(new DeviceWriteQueue(new InMemoryDeviceStore({ 'server-writes': { waiting, refused: [{ account: 'me' }] } })).waiting('me')).toEqual([good]);
	});
});
