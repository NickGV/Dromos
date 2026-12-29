import type { CopyAnswer, CopyStatus } from '../../application';
import type { Translator } from '../../i18n';
import { agoText, minutesSince } from './syncBanner';

/** The line under the switch of the copy in the vault (H3 S14): what it does, and how the last copy went. */
export function vaultCopyText(status: CopyStatus, now: Date, t: Translator): string {
	const parts = [t('settings.copy.desc')];
	if (status.kind === 'on' && status.copiedAt !== null) parts.push(t('settings.copy.last', { ago: agoText(minutesSince(status.copiedAt, now), t) }));
	if (status.kind === 'on' && status.failed) parts.push(t('settings.copy.failed'));
	return parts.join(' ');
}

/** Why the copy was not turned on; `null` when it was. */
export function copyRefusalText(answer: CopyAnswer, t: Translator): string | null {
	switch (answer) {
		case 'on':
			return null;
		case 'no-history':
			return t('settings.copy.noHistory');
		case 'no-answer':
			return t('settings.copy.noAnswer');
	}
}
