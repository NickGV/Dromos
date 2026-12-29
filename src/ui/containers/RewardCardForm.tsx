import { useEffect, useRef, useState } from 'react';
import { BLANK_REWARD, rewardProblem, type EditRewards, type RewardOutcome } from '../../application';
import { useT } from '../i18n';
import { RewardCard } from '../organisms/RewardCard';
import { rewardFailure } from '../presenters/rewardView';

const PROBLEMS = { 'no-name': 'shop.reward.noName', 'no-price': 'shop.reward.noPrice' } as const;

export interface RewardCardFormProps {
	readonly rewards: Pick<EditRewards, 'add'>;
	/** The id the reward will have, the same for every try. */
	readonly newId: string;
	/** It was added; or it was not, and the card is closed already: nobody would see it said there. */
	readonly onDone: (outcome: RewardOutcome) => void;
}

/** Holds the draft of a new reward while its card is open, and adds it (H3 S17). Closing the card drops the draft. */
export function RewardCardForm({ rewards, newId, onDone }: RewardCardFormProps) {
	const t = useT();
	const [draft, setDraft] = useState(BLANK_REWARD);
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState<string | null>(null);
	const mounted = useRef(true);
	useEffect(() => {
		mounted.current = true;
		return () => void (mounted.current = false);
	}, []);

	const add = async (): Promise<void> => {
		const problem = rewardProblem(draft);
		if (problem !== null) return setMessage(t(PROBLEMS[problem]));
		setBusy(true);
		setMessage(null);
		const outcome = await rewards.add(newId, draft);
		if (outcome.kind !== 'failed' || !mounted.current) return onDone(outcome);
		setBusy(false);
		setMessage(rewardFailure(outcome.status, t));
	};

	return <RewardCard draft={draft} busy={busy} message={message} onChange={setDraft} onSave={() => void add()} />;
}
