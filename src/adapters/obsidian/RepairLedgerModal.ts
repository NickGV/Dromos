import { Modal, type App } from 'obsidian';
import type { LedgerRepairPlan } from '../../domain';
import type { Translator } from '../../i18n';
import { repairLedgerView } from './repairLedgerView';

export interface RepairLedgerModalDeps {
	readonly t: Translator;
	readonly plan: LedgerRepairPlan;
	/** Called once, only when the user confirms; the modal has closed by then. */
	readonly confirm: () => void;
}

/**
 * The confirmation of "Repair the ledger" (perf-improvements S1): how many lines would go from each
 * note, and how many unreadable lines stay. It removes nothing itself; closing it or cancelling leaves the ledger as it is.
 */
export class RepairLedgerModal extends Modal {
	constructor(
		app: App,
		private readonly deps: RepairLedgerModalDeps,
	) {
		super(app);
	}

	onOpen(): void {
		const { t, plan, confirm } = this.deps;
		const view = repairLedgerView(plan, t);
		this.setTitle(t('repair.title'));
		this.contentEl.createEl('p', { text: view.summary });
		const list = this.contentEl.createEl('ul');
		for (const note of view.notes) list.createEl('li', { text: note });
		if (view.kept !== null) this.contentEl.createEl('p', { text: view.kept, cls: 'setting-item-description' });

		const buttons = this.contentEl.createDiv({ cls: 'modal-button-container' });
		const remove = buttons.createEl('button', { text: t('repair.confirm'), cls: 'mod-warning' });
		remove.addEventListener('click', () => {
			this.close();
			confirm();
		});
		buttons.createEl('button', { text: t('repair.cancel') }).addEventListener('click', () => this.close());
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
