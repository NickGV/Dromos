import { Modal, type App } from 'obsidian';
import type { ProbeProgress } from '../../application/diagnostics/probeResults';
import type { Translator } from '../../i18n';
import type { Clipboard } from '../../ports';
import { showNotice } from './showNotice';

export interface PerformanceReportModalDeps {
	readonly t: Translator;
	readonly clipboard: Clipboard;
	/**
	 * Measures and resolves with the report text. It reports its progress, stops when `signal` aborts, and
	 * runs in `win`, the window the modal is shown in.
	 */
	readonly produce: (progress: (progress: ProbeProgress) => void, signal: AbortSignal, win: Window) => Promise<string>;
}

/**
 * The performance report (perf-diagnostics S1): says it is measuring, with its progress, then shows the
 * report as text with a "Copy report" button. Closing it mid-run stops the measuring; nothing is updated
 * afterwards and nothing throws. It writes nothing and sends nothing: copying is the user's own action.
 */
export class PerformanceReportModal extends Modal {
	private readonly controller = new AbortController();
	private closed = false;

	constructor(
		app: App,
		private readonly deps: PerformanceReportModalDeps,
	) {
		super(app);
	}

	onOpen(): void {
		const { t } = this.deps;
		this.modalEl.addClass('dromos-perf-report');
		this.setTitle(t('perf.title'));
		const status = this.contentEl.createEl('p', { text: t('perf.measuring'), cls: 'dromos-perf-status' });
		void this.measure(status);
	}

	onClose(): void {
		this.closed = true;
		this.controller.abort();
		this.contentEl.empty();
	}

	private async measure(status: HTMLElement): Promise<void> {
		const { t } = this.deps;
		const progress = (step: ProbeProgress): void => {
			if (!this.closed) status.setText(progressText(t, step));
		};
		try {
			const report = await this.deps.produce(progress, this.controller.signal, this.containerEl.win);
			if (!this.closed) this.show(status, report);
		} catch {
			if (!this.closed) status.setText(t('perf.failed'));
		}
	}

	private show(status: HTMLElement, report: string): void {
		const { t, clipboard } = this.deps;
		status.setText(t('perf.note'));
		this.contentEl.createEl('pre', { text: report, cls: 'dromos-perf-text' });
		const copy = this.contentEl.createEl('button', { text: t('perf.copy'), cls: 'mod-cta' });
		copy.addEventListener('click', () => {
			clipboard.copy(report).then(
				() => showNotice(t('perf.copied')),
				() => showNotice(t('perf.copyFailed')),
			);
		});
	}
}

function progressText(t: Translator, progress: ProbeProgress): string {
	const params = { done: progress.done ?? 0, total: progress.total ?? 0 };
	switch (progress.step) {
		case 'device':
			return t('perf.progress.device');
		case 'frames':
			return t('perf.progress.frames');
		case 'vault':
			return t('perf.progress.vault', params);
		case 'art':
			return t('perf.progress.art', params);
		case 'video':
			return t('perf.progress.video');
	}
}
