import { planLedgerRepair, type LedgerRepairPlan } from '../domain';
import type { LedgerRepository } from '../ports';

export interface RepairLedgerDeps {
	readonly ledger: LedgerRepository;
}

/**
 * "Repair the ledger" (perf-improvements S1): finds the unreadable lines that only hold copies of rows
 * the ledger reads (`planLedgerRepair`) so the user can confirm, and removes those the ledger still covers when it writes. `plan` writes nothing and
 * rejects when the ledger cannot be read, so nothing is ever removed on a guess.
 */
export class RepairLedger {
	constructor(private readonly deps: RepairLedgerDeps) {}

	async plan(): Promise<LedgerRepairPlan> {
		const { rows, unreadable } = await this.deps.ledger.readAll();
		return planLedgerRepair(rows, unreadable);
	}

	/** Removes the plan's removable lines; answers how many it removed. */
	apply(plan: LedgerRepairPlan): Promise<number> {
		return this.deps.ledger.removeUnreadable(plan.removable);
	}
}
