import type { FailedStatus, RewardOutcome } from '../../application';
import type { Reward } from '../../domain';
import type { Translator } from '../../i18n';
import { goldText, type PurchaseConfirmView } from './shopView';
import { waitText } from './syncBanner';

/** The toast after adding or deleting a reward (H3 S17): what was done, or why it was not. */
export function rewardMessage(outcome: RewardOutcome, t: Translator): string {
	if (outcome.kind === 'failed') return rewardFailure(outcome.status, t);
	return t(outcome.kind === 'added' ? 'shop.reward.added' : 'shop.reward.deleted', { name: outcome.reward.name });
}

/** Why a reward was not added or deleted. Both can be tried again without doing it twice. */
export function rewardFailure(status: FailedStatus, t: Translator): string {
	switch (status.kind) {
		case 'offline':
			return t('shop.reward.failed.offline');
		case 'unauthorized':
			return t('shop.reward.failed.unauthorized');
		case 'rate-limited':
			return t('shop.reward.failed.rateLimited', { wait: waitText(status.retryAfterSeconds, t) });
		case 'error':
			return t('shop.reward.failed.error');
	}
}

/** What is asked before a reward is deleted. */
export function rewardDeleteView(reward: Reward, t: Translator): PurchaseConfirmView {
	return {
		label: t('shop.reward.delete.aria'),
		title: t('shop.reward.delete.title', { name: reward.name }),
		lines: [{ term: t('shop.confirm.price'), value: goldText(reward.price, t) }],
		note: t('shop.reward.delete.note'),
		confirm: t('shop.reward.delete'),
		cancel: t('shop.confirm.cancel'),
	};
}
