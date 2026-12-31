import { effectiveSkills, type Campaign, type CampaignTask } from '../domain';
import type { CampaignRepository } from '../ports';
import type { LinkOutcome, SendTask, TaskToSend } from './SendTask';

export interface LinkTaskToCampaignDeps {
	readonly repository: CampaignRepository;
	readonly send: SendTask;
	/** A link that opens the campaign note, put in the to-do's notes. Built by the composition root. */
	readonly noteLink: (campaignPath: string) => string;
	/**
	 * True when the server said in the last sync that it does not have this id any more (ADR-021): the
	 * only id "Enviar de nuevo" may replace.
	 */
	readonly deleted: (habiticaId: string) => boolean;
}

/**
 * "Enviar" (S6): creates the to-do of a project task and writes its id back
 * into the note. Idempotent: a task that already has an id is never created again, but by
 * `resend`, and only once the server said it was deleted (ADR-021). Never rejects.
 */
export class LinkTaskToCampaign {
	private readonly inFlight = new Map<string, Promise<LinkOutcome>>();

	constructor(private readonly deps: LinkTaskToCampaignDeps) {}

	/** Runs one link per task; a second call for the same task joins the one already running. */
	execute(campaignPath: string, taskTitle: string): Promise<LinkOutcome> {
		return this.once(`send\u0000${campaignPath}\u0000${taskTitle}`, () => this.run(campaignPath, taskTitle, false));
	}

	/**
	 * "Enviar de nuevo" (ADR-021): creates again, as a first send does, the to-do the server said
	 * is deleted, and replaces its id in the note only while the note still holds that id. A task whose
	 * id the server did not say is deleted, or that the note no longer holds, is `changed` and nothing
	 * is created. A second call joins the one running.
	 */
	resend(campaignPath: string, taskTitle: string): Promise<LinkOutcome> {
		return this.once(`resend\u0000${campaignPath}\u0000${taskTitle}`, () => this.run(campaignPath, taskTitle, true));
	}

	private once(key: string, start: () => Promise<LinkOutcome>): Promise<LinkOutcome> {
		const running = this.inFlight.get(key);
		if (running) return running;

		const started = start().finally(() => this.inFlight.delete(key));
		this.inFlight.set(key, started);
		return started;
	}

	private async run(campaignPath: string, taskTitle: string, again: boolean): Promise<LinkOutcome> {
		const { repository, send, deleted } = this.deps;
		const place = `${campaignPath}\u0000${taskTitle}`;
		const campaign = (await repository.listActive()).find((candidate) => candidate.path === campaignPath);
		if (!campaign) return { kind: 'not-found' };
		if (campaign.kind !== 'project') return { kind: 'not-a-project' };

		const tasks = campaign.tasks.filter((task) => task.title === taskTitle);
		if (tasks.length === 0) return { kind: 'not-found' };

		if (again) {
			const target = tasks.find((task) => task.habiticaId !== null && deleted(task.habiticaId));
			const oldId = target?.habiticaId;
			if (!target || !oldId) return { kind: 'changed', habiticaId: null };
			return send.relink(place, oldId, this.todoOf(campaign, target), (newId) => repository.relinkHabiticaId(campaignPath, taskTitle, oldId, newId));
		}

		// The task `linkHabiticaId` will link: the first one with that title and no id yet.
		const target = tasks.find((task) => task.habiticaId === null);
		if (!target) return { kind: 'already-linked' };
		return send.link(place, this.todoOf(campaign, target), (habiticaId) => repository.linkHabiticaId(campaignPath, taskTitle, habiticaId));
	}

	/** The to-do of `task`, with its skills or the campaign's. */
	private todoOf(campaign: Campaign, task: CampaignTask): TaskToSend {
		return {
			title: task.title,
			notes: `Dromos · ${campaign.title}\n${this.deps.noteLink(campaign.path)}`,
			skills: effectiveSkills(campaign, task),
			checklist: [],
			repeat: null,
		};
	}
}
