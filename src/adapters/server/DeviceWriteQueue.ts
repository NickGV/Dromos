import { WRITE_REFUSALS, type DeviceStore, type NewServerTask, type RefusedWrite, type TaskChanges, type TaskWrite, type WaitingWrite, type WriteQueue } from '../../ports';
import { dayFrom, flagFrom, listFrom, nullable, oneOf, recordFrom, textFrom } from './answers';
import { difficultyFrom, weekdayFrom } from './gameAnswers';

const KEY = 'server-writes';

interface Kept {
	readonly waiting: readonly WaitingWrite[];
	readonly refused: readonly RefusedWrite[];
}

/**
 * The writes that wait, in this device's own store (H3 S13). Every step reads the store and writes it back in one go:
 * a plugin that is reloaded has for a moment two of these at work, and neither writes over what the other did.
 */
export class DeviceWriteQueue implements WriteQueue {
	constructor(private readonly store: DeviceStore) {}

	waiting(account: string): readonly WaitingWrite[] {
		return this.kept().waiting.filter((entry) => entry.account === account);
	}

	add(entry: WaitingWrite): void {
		this.change(({ waiting }) => ({ waiting: [...waiting, entry] }));
	}

	replace(key: string, entry: WaitingWrite): void {
		this.change(({ waiting }) => ({ waiting: waiting.map((other) => (other.key === key ? entry : other)) }));
	}

	remove(key: string): void {
		this.change(({ waiting }) => ({ waiting: waiting.filter((entry) => entry.key !== key) }));
	}

	refuse(refused: RefusedWrite): void {
		this.change((kept) => ({ refused: [...kept.refused, refused] }));
	}

	takeRefused(account: string): readonly RefusedWrite[] {
		const own = this.kept().refused.filter((refused) => refused.account === account);
		if (own.length > 0) this.change(({ refused }) => ({ refused: refused.filter((other) => other.account !== account) }));
		return own;
	}

	private change(step: (kept: Kept) => Partial<Kept>): void {
		const before = this.kept();
		const after = { ...before, ...step(before) };
		this.store.write(KEY, after.waiting.length + after.refused.length === 0 ? null : after);
	}

	/** What the store holds. What cannot be read, which an older version may have kept, is left out. */
	private kept(): Kept {
		const kept = this.store.read(KEY);
		const [waiting, refused] = typeof kept === 'object' && kept !== null ? [(kept as Partial<Kept>).waiting, (kept as Partial<Kept>).refused] : [];
		return { waiting: readable(waiting, waitingFrom), refused: readable(refused, refusedFrom) };
	}
}

function readable<T>(list: unknown, read: (value: unknown) => T): T[] {
	if (!Array.isArray(list)) return [];
	return list.flatMap((value) => {
		try {
			return [read(value)];
		} catch {
			return [];
		}
	});
}

function waitingFrom(json: unknown): WaitingWrite {
	const entry = recordFrom(json);
	return { account: textFrom(entry.account), key: textFrom(entry.key), title: textFrom(entry.title), write: writeFrom(entry.write) };
}

function refusedFrom(json: unknown): RefusedWrite {
	const refused = recordFrom(json);
	return { account: textFrom(refused.account), title: textFrom(refused.title), reason: oneOf(WRITE_REFUSALS)(refused.reason) };
}

function writeFrom(json: unknown): TaskWrite {
	const write = recordFrom(json);
	const kind = oneOf(['complete', 'undo', 'tick', 'untick', 'up', 'down', 'create', 'edit', 'delete'])(write.kind);
	if (kind === 'create') return { kind, task: newTaskFrom(write.task) };
	const taskId = textFrom(write.taskId);
	if (kind === 'edit') return { kind, taskId, changes: changesFrom(write.changes) };
	if (kind === 'delete') return { kind, taskId };
	if (kind === 'tick' || kind === 'untick') return { kind, taskId, itemId: textFrom(write.itemId) };
	return { kind, taskId, day: write.day === 'today' ? 'today' : dayFrom(write.day) };
}

function newTaskFrom(json: unknown): NewServerTask {
	const task = recordFrom(json);
	const kind = oneOf(['todo', 'daily', 'habit'])(task.kind);
	const said = { id: textFrom(task.id), title: textFrom(task.title), notes: textFrom(task.notes), tags: listFrom(task.tags, textFrom) };
	if (kind === 'habit') return { ...said, kind, up: flagFrom(task.up), down: flagFrom(task.down) };
	const played = { ...said, checklist: listFrom(task.checklist, itemFrom), ...sent(task, { difficulty: difficultyFrom }) };
	return kind === 'todo' ? { ...played, kind, ...sent(task, { dueOn: dayFrom }) } : { ...played, kind, weekdays: listFrom(task.weekdays, weekdayFrom) };
}

function changesFrom(json: unknown): TaskChanges {
	return sent(recordFrom(json), {
		title: textFrom,
		notes: textFrom,
		tags: (value) => listFrom(value, textFrom),
		difficulty: difficultyFrom,
		dueOn: nullable(dayFrom),
		weekdays: (value) => listFrom(value, weekdayFrom),
		up: flagFrom,
		down: flagFrom,
		checklist: (value) => listFrom(value, itemFrom),
	});
}

function itemFrom(json: unknown): { readonly id?: string; readonly title: string } {
	const item = recordFrom(json);
	return { ...sent(item, { id: textFrom }), title: textFrom(item.title) };
}

/** The fields that were sent, each one read; those that were not stay out. */
function sent<T extends Record<string, unknown>>(fields: Readonly<Record<string, unknown>>, read: { readonly [K in keyof T]: (value: unknown) => T[K] }): Partial<T> {
	return Object.fromEntries(Object.entries(read).flatMap(([name, reader]) => (fields[name] === undefined ? [] : [[name, (reader as (value: unknown) => unknown)(fields[name])]]))) as Partial<T>;
}
