import { isReadingHabit, type Area, type Campaign } from '../domain';
import { isTaskId, type AreaRepository, type CampaignRepository, type Clock, type ServerTask } from '../ports';
import type { CampaignLists, CampaignSnapshot, CampaignState, OpenTodo } from './CampaignState';
import { mergeAreaStatuses, mergeTaskStatuses } from './mergeTaskStatuses';
import type { ServedGame } from './ServedGame';
import { statusForFailure } from './statusForFailure';
import { taskIdOf, taskStatuses } from './taskStatuses';

export interface SyncCampaignsDeps {
	readonly repository: Pick<CampaignRepository, 'listActive'>;
	/** The areas (ADR-017): their reading habits are synced with the campaigns. */
	readonly areas: Pick<AreaRepository, 'listAreas'>;
	readonly game: Pick<ServedGame, 'last' | 'tasks' | 'lastTasks'>;
	readonly clock: Clock;
	readonly state: CampaignState;
	/** True when the address, the user and the key of the server are set. */
	readonly isConfigured: () => boolean;
}

interface Vault {
	readonly campaigns: readonly Campaign[];
	readonly areas: readonly Area[];
}

/**
 * Reads the active campaigns and the areas from the vault and asks the server about the tasks they link (H3 S9):
 * the tasks and habits of the campaigns, and the reading habits of the areas (ADR-017: a habit whose skills, its
 * own or else its area's, include `lector`). The vault is read on every run, so a hand edit shows up. What this
 * device last heard of those tasks shows first, and stays when the server does not answer. Never rejects.
 */
export class SyncCampaigns {
	private inFlight: Promise<CampaignSnapshot> | null = null;

	constructor(private readonly deps: SyncCampaignsDeps) {}

	/**
	 * The open to-dos of the last game this device heard of, in the order of the server, the linked ones too: what a
	 * campaign task can be linked to (link-existing-todo S5). `null` before any.
	 */
	openTodos(): readonly OpenTodo[] | null {
		const last = this.deps.game.last();
		return last && last.state.tasks.flatMap((task) => (task.kind === 'todo' && task.doneOn === null ? [{ habiticaId: task.id, title: task.title }] : []));
	}

	/** True when the last thing the server said about `habiticaId` is that it does not have it: the only id "Send again" may replace (ADR-021). */
	isDeleted(habiticaId: string): boolean {
		return taskStatuses([habiticaId], this.deps.game.lastTasks()).get(habiticaId)?.kind === 'deleted';
	}

	/**
	 * Runs one sync, or returns the one already running. The state reads `syncing` as soon as this returns.
	 * `onRemembered` runs once the state holds the notes with what this device knew, before the server answers.
	 */
	execute(onRemembered: () => void = () => undefined): Promise<CampaignSnapshot> {
		if (this.inFlight === null) {
			this.deps.state.setStatus({ kind: 'syncing' });
			this.inFlight = this.run(onRemembered).finally(() => {
				this.inFlight = null;
			});
		}
		return this.inFlight;
	}

	/**
	 * Re-reads the vault only, with no request: the progress already known is kept and the status stays as it was.
	 * For after a change Dromos itself made to a note. Joins a sync that is already running. Never rejects.
	 */
	async reload(): Promise<CampaignSnapshot> {
		if (this.inFlight) return this.inFlight;
		const { state, game } = this.deps;
		try {
			state.recordVault(merged(await this.readVault(), game.lastTasks()));
		} catch {
			state.setStatus({ kind: 'error' });
		}
		return state.snapshot();
	}

	private async run(onRemembered: () => void): Promise<CampaignSnapshot> {
		const { game, state, isConfigured } = this.deps;
		let vault: Vault;
		try {
			vault = await this.readVault();
		} catch {
			state.setStatus({ kind: 'error' });
			return state.snapshot();
		}
		state.restore(merged(vault, game.lastTasks()), game.last()?.readAt ?? null);
		onRemembered();
		if (isConfigured()) await this.ask(vault);
		else state.setStatus({ kind: 'not-configured' });
		return state.snapshot();
	}

	private async ask(vault: Vault): Promise<void> {
		const { game, clock, state } = this.deps;
		try {
			const tasks = await game.tasks(linkedIds(vault).filter(isTaskId).map(taskIdOf));
			state.recordSuccess(merged(vault, tasks), clock.now());
		} catch (error) {
			// The server may have answered a part of it.
			state.recordPartial(merged(vault, game.lastTasks()), statusForFailure(error));
		}
	}

	private async readVault(): Promise<Vault> {
		const [campaigns, areas] = await Promise.all([this.deps.repository.listActive(), this.deps.areas.listAreas()]);
		return { campaigns, areas };
	}
}

/** The ids of the tasks and habits of the projects, and of the reading habits of the areas, as the notes write them. */
function linkedIds({ campaigns, areas }: Vault): string[] {
	const items = [
		...campaigns.filter(({ kind }) => kind === 'project').flatMap(({ tasks, habits }) => [...tasks, ...habits]),
		...areas.flatMap((area) => area.habits.filter((habit) => isReadingHabit(habit, area))),
	];
	return items.flatMap(({ habiticaId }) => (habiticaId ? [habiticaId] : []));
}

/** The lists with what `tasks` says of the tasks they link: the campaigns' issues first, then the areas'. */
function merged(vault: Vault, tasks: ReadonlyMap<string, ServerTask | null>): CampaignLists {
	const statuses = taskStatuses(linkedIds(vault), tasks);
	const { campaigns, issues } = mergeTaskStatuses(vault.campaigns, statuses);
	const { areas, issues: areaIssues } = mergeAreaStatuses(vault.areas, statuses);
	return { campaigns, areas, issues: [...issues, ...areaIssues] };
}
