import type { RewardDraft } from '../../application';
import { useT } from '../i18n';

export interface RewardCardProps {
	readonly draft: RewardDraft;
	/** It is on its way: the button waits for it. */
	readonly busy: boolean;
	/** What keeps it from being added. */
	readonly message: string | null;
	readonly onChange: (draft: RewardDraft) => void;
	readonly onSave: () => void;
}

/** The card of a new reward (H3 S17), over the workspace: its name, what it costs and its notes, in the fields of the card of a quest. */
export function RewardCard({ draft, busy, message, onChange, onSave }: RewardCardProps) {
	const t = useT();
	return (
		<form
			className="dromos-quest-card"
			onSubmit={(event) => {
				event.preventDefault();
				if (!busy) onSave();
			}}
		>
			<h2 className="dromos-quest-card-title">{t('shop.reward.new')}</h2>
			<label className="dromos-field">
				<span className="dromos-field-name">{t('shop.reward.name')}</span>
				<input type="text" value={draft.name} maxLength={500} autoFocus onChange={(event) => onChange({ ...draft, name: event.target.value })} />
			</label>
			<label className="dromos-field">
				<span className="dromos-field-name">{t('shop.reward.price')}</span>
				<input type="text" inputMode="numeric" value={draft.price} maxLength={15} onChange={(event) => onChange({ ...draft, price: event.target.value })} />
			</label>
			<label className="dromos-field">
				<span className="dromos-field-name">{t('shop.reward.notes')}</span>
				<textarea rows={3} value={draft.notes} maxLength={20_000} onChange={(event) => onChange({ ...draft, notes: event.target.value })} />
			</label>
			<p className="dromos-field-hint">{t('shop.reward.hint')}</p>
			{message === null ? null : (
				<p className="dromos-quest-card-message" role="alert">
					{message}
				</p>
			)}
			<div className="dromos-quest-card-actions">
				<button type="submit" className="dromos-btn is-primary" aria-disabled={busy}>
					{t(busy ? 'shop.reward.adding' : 'shop.reward.add')}
				</button>
			</div>
		</form>
	);
}
