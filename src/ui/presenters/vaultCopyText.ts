import type { CopyStatus, CopyTrouble } from '../../application';
import type { Translator } from '../../i18n';
import { agoText, minutesSince } from './syncBanner';

const TROUBLE_KEYS = {
	partial: 'settings.copy.partial',
	'skills-ahead': 'settings.copy.skillsAhead',
	'no-answer': 'settings.copy.noAnswer',
	'no-character': 'settings.copy.noCharacter',
	behind: 'settings.copy.behind',
} as const satisfies Readonly<Record<CopyTrouble, string>>;

/** The line under the switch of the copy in the vault (H3 S14): what it does, and how the last copy went. */
export function vaultCopyText(status: CopyStatus, now: Date, t: Translator): string {
	const parts = [t('settings.copy.desc')];
	if (status.kind === 'on' && status.copiedAt !== null) parts.push(t('settings.copy.last', { ago: agoText(minutesSince(status.copiedAt, now), t) }));
	if (status.kind === 'on' && status.trouble !== null) parts.push(t(TROUBLE_KEYS[status.trouble]));
	return parts.join(' ');
}

/** Why the copy was not turned on. */
export function copyRefusalText(trouble: CopyTrouble, t: Translator): string {
	return t('settings.copy.refused', { reason: t(TROUBLE_KEYS[trouble]) });
}
