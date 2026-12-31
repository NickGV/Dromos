import { skillTag, WEEKDAYS, type Weekday } from '../domain';
import { GameServerError, type GameServer, type LinkResult, type NewServerTask, type RelinkResult } from '../ports';
import type { ServedGame } from './ServedGame';
import { statusForFailure, type FailedStatus } from './statusForFailure';

export type LinkOutcome =
	| { readonly kind: 'linked'; readonly habiticaId: string }
	/** The task already has an id: nothing was created. */
	| { readonly kind: 'already-linked' }
	| { readonly kind: 'not-found' }
	| { readonly kind: 'not-a-project' }
	/** The server did not say that the task was created, so nothing was written in the note. */
	| { readonly kind: 'failed'; readonly status: FailedStatus }
	/** The task exists but its id could not be written into the note. */
	| { readonly kind: 'write-failed'; readonly habiticaId: string }
	/** The note was linked meanwhile, so the task just created is a duplicate the user has to delete. */
	| { readonly kind: 'duplicate'; readonly habiticaId: string }
	/**
	 * "Enviar de nuevo" (ADR-021): the note, or the server's answer, no longer says the task was
	 * deleted, so its id was not replaced. `habiticaId` is `null` when nothing was created, and the
	 * id of the new task, a copy the user has to delete, when the note changed while it was created.
	 */
	| { readonly kind: 'changed'; readonly habiticaId: string | null };

/** A task as a note asks for it. */
export interface TaskToSend {
	readonly title: string;
	readonly notes: string;
	/** The ids of the skills it feeds. */
	readonly skills: readonly string[];
	/** The texts of its checklist, in order. */
	readonly checklist: readonly string[];
	/** The weekdays a daily is due on; `null` for a to-do. */
	readonly repeat: readonly Weekday[] | null;
}

export interface SendTaskDeps {
	readonly server: Pick<GameServer, 'createTask'>;
	readonly game: Pick<ServedGame, 'changed'>;
	/** A new random id. */
	readonly newId: () => string;
}

/**
 * Creates a task on the server and writes its id into the note (H3 S10): the part "Enviar" shares between a
 * campaign's task, a habit and a reading. The id is chosen here and kept until the note has it, so sending again
 * what got no answer, or what could not be written, finds the same task instead of making another. If creating
 * fails nothing is written; if writing fails the id is returned so it reaches the user. Never rejects.
 */
export class SendTask {
	/** The id of each task that was sent and that no note has yet, by what it was sent for. */
	private readonly unlinked = new Map<string, string>();

	constructor(private readonly deps: SendTaskDeps) {}

	/** `place` names what is sent: its note and its title. */
	link(place: string, task: TaskToSend, link: (habiticaId: string) => Promise<LinkResult>): Promise<LinkOutcome> {
		return this.send(`link\u0000${place}`, task, async (habiticaId) => {
			const result = await link(habiticaId);
			if (result === 'linked') return { kind: 'linked', habiticaId };
			if (result === 'already-linked') return { kind: 'duplicate', habiticaId };
			return null;
		});
	}

	/**
	 * "Enviar de nuevo" (ADR-021): creates again the task that had `oldId` and replaces that id through
	 * `relink`, a compare-and-swap. If the note no longer holds it the new one is returned as `changed`.
	 */
	relink(place: string, oldId: string, task: TaskToSend, relink: (habiticaId: string) => Promise<RelinkResult>): Promise<LinkOutcome> {
		return this.send(`relink ${oldId}\u0000${place}`, task, async (habiticaId) => ((await relink(habiticaId)) === 'relinked' ? { kind: 'linked', habiticaId } : { kind: 'changed', habiticaId }));
	}

	/** Creates, then writes: `write` answers the outcome, or `null` (or a rejection) for an id that could not be written. */
	private async send(place: string, task: TaskToSend, write: (habiticaId: string) => Promise<LinkOutcome | null>): Promise<LinkOutcome> {
		const { server, game, newId } = this.deps;
		const key = `${task.repeat === null ? 'todo' : 'daily'} ${place}`;
		const id = this.unlinked.get(key) ?? newId();
		this.unlinked.set(key, id);
		try {
			await server.createTask(newTask(id, task));
		} catch (error) {
			// Nobody else has this id: it is the same task, which arrived before and was not heard of.
			if (!(error instanceof GameServerError && error.reason === 'id_taken')) return { kind: 'failed', status: statusForFailure(error) };
		} finally {
			game.changed();
		}

		try {
			const outcome = await write(id);
			if (outcome) {
				this.unlinked.delete(key);
				return outcome;
			}
		} catch {
			// Fall through: the task exists, so the id must reach the user.
		}
		return { kind: 'write-failed', habiticaId: id };
	}
}

function newTask(id: string, { title, notes, skills, checklist, repeat }: TaskToSend): NewServerTask {
	const sent = { id, title, notes, tags: skills.map(skillTag), checklist: checklist.map((text) => ({ title: text })) };
	// The week of the server begins on Sunday, 0; the one of the notes, on Monday.
	return repeat === null ? { ...sent, kind: 'todo' } : { ...sent, kind: 'daily', weekdays: repeat.map((day) => (WEEKDAYS.indexOf(day) + 1) % 7) };
}
