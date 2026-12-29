import type { Skill } from '../domain';
import type { ProjectionSaveResult, SkillProjection } from './Projections';

/** A skill note that could not be read, with the reason, so the Skills page can list it. */
export interface InvalidSkillNote {
	readonly path: string;
	readonly reason: string;
}

export interface SkillLoadResult {
	readonly skills: readonly Skill[];
	readonly invalid: readonly InvalidSkillNote[];
}

/** The skills stored in the vault, `Dromos/Skills/<id>.md`. */
export interface SkillRepository {
	list(): Promise<SkillLoadResult>;

	/**
	 * Writes the derived fields of one skill note. It touches nothing else and does
	 * not rewrite a note that already holds the projection. It never locks a skill, nor takes
	 * its XP down unless what the note holds is `written`, the XP the last copy left there.
	 */
	writeProjection(skillId: string, projection: SkillProjection, written: number | null): Promise<ProjectionSaveResult>;
}
