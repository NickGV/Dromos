import type { FailedStatus, LinkOutcome } from '../../application';
import type { Translator } from '../../i18n';
import type { BannerTone } from './syncBanner';

/** The message shown after pressing "Enviar" or "Enviar de nuevo". */
export interface LinkOutcomeView {
	readonly tone: BannerTone;
	readonly message: string;
}

export function linkOutcomeView(outcome: LinkOutcome, t: Translator): LinkOutcomeView {
	switch (outcome.kind) {
		case 'linked':
			return { tone: 'success', message: t('link.linked') };
		case 'already-linked':
			return { tone: 'neutral', message: t('link.alreadyLinked') };
		case 'not-found':
			return { tone: 'warning', message: t('link.notFound') };
		case 'not-a-project':
			return { tone: 'warning', message: t('link.notAProject') };
		case 'failed':
			return sendFailureView(outcome.status, t);
		case 'duplicate':
			return { tone: 'warning', message: t('link.duplicate', { id: outcome.habiticaId }) };
		case 'write-failed':
			return { tone: 'error', message: t('link.writeFailed', { id: outcome.habiticaId }) };
		case 'changed':
			return { tone: 'warning', message: outcome.habiticaId === null ? t('link.changed') : t('link.changedSent', { id: outcome.habiticaId }) };
	}
}

/** Why a task could not be sent, in the same words wherever Dromos sends one. */
export function sendFailureView(status: FailedStatus, t: Translator): LinkOutcomeView {
	switch (status.kind) {
		case 'offline':
			return { tone: 'warning', message: t('link.offline') };
		case 'unauthorized':
			return { tone: 'error', message: t('link.unauthorized') };
		case 'rate-limited':
			return { tone: 'warning', message: t('link.rateLimited') };
		case 'error':
			return { tone: 'error', message: t('link.unknown') };
	}
}
