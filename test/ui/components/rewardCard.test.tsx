import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BLANK_REWARD } from '../../../src/application';
import { createTranslator } from '../../../src/i18n';
import { I18nProvider } from '../../../src/ui/i18n';
import { RewardCard, type RewardCardProps } from '../../../src/ui/organisms/RewardCard';
import { ShopConfirm } from '../../../src/ui/organisms/ShopConfirm';
import { rewardDeleteView, rewardFailure, rewardMessage } from '../../../src/ui/presenters/rewardView';
import { aReward } from '../../fakes/rewards';

const en = createTranslator('en');
const es = createTranslator('es');
const noop = () => undefined;
const COFFEE = aReward('r-coffee', 'Coffee out', 20);
const card = (props: Partial<RewardCardProps> = {}, t = en) =>
	renderToStaticMarkup(
		<I18nProvider t={t}>
			<RewardCard draft={BLANK_REWARD} busy={false} message={null} onChange={noop} onSave={noop} {...props} />
		</I18nProvider>,
	);

describe('RewardCard (H3 S17)', () => {
	it('asks for the name, the price and the notes, with the numbers of a phone for the price', () => {
		const html = card({ draft: { name: 'A film', price: '4', notes: 'On a Friday' } });

		expect(html).toContain('<h2 class="dromos-quest-card-title">New reward</h2>');
		expect(html).toMatch(/Name<\/span><input type="text"[^>]*value="A film"/);
		expect(html).toMatch(/Price in gold<\/span><input type="text" inputMode="numeric"[^>]*value="4"/);
		expect(html).toMatch(/<textarea[^>]*>On a Friday<\/textarea>/);
		expect(html).toContain('To change a reward later, delete it and add it again.');
	});

	it('says what keeps it from being added, and holds its button while it is on its way', () => {
		expect(card({ message: 'Write a name' })).toContain('role="alert">Write a name</p>');
		expect(card({ busy: true })).toMatch(/<button type="submit"[^>]*aria-disabled="true">Adding…<\/button>/);
		expect(card({}, es)).toMatch(/<button type="submit"[^>]*>Agregar<\/button>/);
	});
});

describe('what came of a reward (H3 S17)', () => {
	it('says what was added or deleted', () => {
		expect(rewardMessage({ kind: 'added', reward: COFFEE }, en)).toBe('Coffee out: added to your rewards');
		expect(rewardMessage({ kind: 'deleted', reward: COFFEE }, es)).toBe('Coffee out: borrada de tus recompensas');
	});

	it.each([
		[{ kind: 'offline' }, 'Your server did not answer. Try again.'],
		[{ kind: 'unauthorized' }, 'The server refused it: check the key in the Dromos settings, and that it can edit.'],
		[{ kind: 'rate-limited', retryAfterSeconds: 9 }, 'Too many requests to the server: wait 9 seconds and try again.'],
		[{ kind: 'error' }, 'The server could not do it. Try again in a few minutes.'],
	] as const)('says why it could not (%j)', (status, text) => {
		expect(rewardFailure(status, en)).toBe(text);
		expect(rewardMessage({ kind: 'failed', status }, en)).toBe(text);
	});

	it('asks before deleting, naming the reward, and says what stays', () => {
		const view = rewardDeleteView(COFFEE, en);
		const html = renderToStaticMarkup(<ShopConfirm view={view} answer={noop} />);

		expect(view).toMatchObject({ label: 'Confirm the deletion', title: 'Delete Coffee out?', confirm: 'Delete', cancel: 'Cancel' });
		expect(html).toMatch(/Price<\/dt><dd[^>]*>20 gold<\/dd>/);
		expect(html).toContain('<p class="dromos-shop-confirm-note">What you already bought stays in your purchases.</p>');
	});
});
