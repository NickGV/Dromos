import type { LedgerRepairPlan } from '../../domain';
import { plural, type Translator } from '../../i18n';

/** What the confirmation of "Repair the ledger" shows: what goes, note by note, and what stays. */
export interface RepairLedgerView {
	readonly summary: string;
	readonly notes: readonly string[];
	/** Says how many unreadable lines stay; `null` when none does. */
	readonly kept: string | null;
}

/** The note's file name, which tells the month and the device. */
function noteLabel(path: string): string {
	return path.slice(path.lastIndexOf('/') + 1);
}

export function repairLedgerView(plan: LedgerRepairPlan, t: Translator): RepairLedgerView {
	return {
		summary: plural(t, 'repair.summary', plan.removable.length),
		notes: plan.perNote.map((note) => plural(t, 'repair.note', note.count, { note: noteLabel(note.path) })),
		kept: plan.kept.length === 0 ? null : plural(t, 'repair.kept', plan.kept.length),
	};
}

/** The toast when no line can be removed; it still says how many unreadable lines remain. */
export function repairNothingMessage(plan: LedgerRepairPlan, t: Translator): string {
	return plan.kept.length === 0 ? t('repair.nothing') : `${t('repair.nothing')} ${plural(t, 'repair.kept', plan.kept.length)}`;
}

export function repairDoneMessage(removed: number, t: Translator): string {
	return plural(t, 'repair.done', removed);
}
