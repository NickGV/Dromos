import { TaskSourceError, type DeviceStore, type LinkedTasks, type TaskStatus, type TaskStatusSource } from '../../ports';
import type { HabiticaClient } from './HabiticaClient';
import { readHabiticaTask, readHabiticaTasks, type HabiticaTaskDto } from './habiticaTask';
import { checklistOf, localDate } from './questMapper';

const TODOS_PATH = '/tasks/user?type=todos';
/** Habitica returns only the 30 most recently completed to-dos here. */
const COMPLETED_PATH = '/tasks/user?type=completedTodos';
/** Every daily of the account, due today or not: the one the quests read too. */
const DAILIES_PATH = '/tasks/user?type=dailys';
const HABITICA_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Habitica allows 30 requests per minute; a sync already spends two on quests and up to three on lists. */
const DEFAULT_MAX_LOOKUPS = 10;
const DELETED: TaskStatus = { kind: 'deleted' };
/** Device-store key of the to-do ids Habitica answered 404 for (perf-improvements S3). */
const GONE_KEY = 'habitica.gone';
/** Oldest ids drop first. Habitica ids are 36 characters, so this stays a few kilobytes. */
const MAX_GONE = 500;

/**
 * Status of linked Habitica tasks (S4, ADR-021). For the to-dos, reads the open and the recently
 * completed lists, then looks up one by one the ids neither answered, because `completedTodos`
 * forgets everything past the 30 most recent; a 404 there is `deleted`. For the dailies, reads the
 * one list of dailies: a daily in it has its streak, one not in it is `deleted`, so a daily never
 * spends a lookup. With `openTodos`, every open to-do of the open list is answered too, with its
 * title (link-existing-todo S5). A list is only asked for when some id needs it. Rejects only with
 * `TaskSourceError`, and then answers nothing, so nothing is taken for deleted. With a device
 * store, a to-do that answered 404 is remembered and answered `deleted` without a request from
 * then on (a deleted task never comes back); the ledger still settles it, as before.
 */
export class HabiticaTaskStatusSource implements TaskStatusSource {
	constructor(
		private readonly client: HabiticaClient,
		private readonly maxLookups: number = DEFAULT_MAX_LOOKUPS,
		private readonly store?: DeviceStore,
	) {}

	async fetchStatuses({ todos, dailies, openTodos = false }: LinkedTasks): Promise<ReadonlyMap<string, TaskStatus>> {
		const statuses = new Map<string, TaskStatus>();
		const wantedDailies = [...new Set(dailies)];
		const wantedTodos = [...new Set(todos)].filter((id) => !wantedDailies.includes(id));
		for (const id of [...wantedTodos, ...wantedDailies]) if (!HABITICA_ID.test(id)) statuses.set(id, { kind: 'missing' });

		const gone = this.readGone();
		for (const id of wantedTodos) if (!statuses.has(id) && gone.includes(id)) statuses.set(id, DELETED);

		const validTodos = wantedTodos.filter((id) => !statuses.has(id));
		const validDailies = wantedDailies.filter((id) => !statuses.has(id));
		if (validTodos.length === 0 && validDailies.length === 0 && !openTodos) return statuses;

		try {
			if (validTodos.length > 0 || openTodos) {
				for (const path of validTodos.length > 0 ? [TODOS_PATH, COMPLETED_PATH] : [TODOS_PATH]) {
					for (const dto of readHabiticaTasks(await this.client.get(path))) {
						const id = idOf(dto);
						if (statuses.has(id)) continue;
						const status = statusOf(dto);
						const title = typeof dto.text === 'string' ? dto.text.trim() : '';
						if (openTodos && path === TODOS_PATH && status.kind === 'open' && HABITICA_ID.test(id) && title !== '') statuses.set(id, { ...status, title });
						else if (validTodos.includes(id)) statuses.set(id, status);
					}
				}
			}
			if (validDailies.length > 0) {
				const listed = new Map(readHabiticaTasks(await this.client.get(DAILIES_PATH)).map((dto) => [idOf(dto), dto]));
				for (const id of validDailies) {
					const dto = listed.get(id);
					statuses.set(id, dto ? statusOf(dto) : DELETED);
				}
			}
			for (const id of validTodos.filter((candidate) => !statuses.has(candidate)).slice(0, this.maxLookups)) {
				const data = await this.client.find(`/tasks/${encodeURIComponent(id)}`);
				statuses.set(id, data === null ? DELETED : statusOf(readHabiticaTask(data)));
				if (data === null) this.remember(id);
			}
			return statuses;
		} catch (error) {
			if (error instanceof TaskSourceError) throw error;
			// Unexpected errors are replaced, not wrapped: their messages may carry credentials.
			throw new TaskSourceError('Unknown', null, 'Habitica tasks could not be read');
		}
	}

	private readGone(): string[] {
		return this.store ? idsIn(this.store.read(GONE_KEY)) : [];
	}

	private remember(id: string): void {
		if (!this.store) return;
		const kept = [...this.readGone().filter((known) => known !== id), id];
		this.store.write(GONE_KEY, kept.slice(-MAX_GONE));
	}
}

// Kept apart from the class so a store that holds anything else reads as empty.
function idsIn(value: unknown): string[] {
	return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];
}

function idOf(dto: HabiticaTaskDto): string {
	return dto.id ?? dto._id ?? '';
}

function statusOf(dto: HabiticaTaskDto): TaskStatus {
	if (dto.type === 'daily') return { kind: 'daily', streak: typeof dto.streak === 'number' && Number.isFinite(dto.streak) && dto.streak > 0 ? Math.floor(dto.streak) : 0 };
	const subtasks = checklistOf(dto.checklist);
	return dto.completed === true ? { kind: 'completed', completedOn: localDate(dto.dateCompleted), ...subtasks } : { kind: 'open', ...subtasks };
}
