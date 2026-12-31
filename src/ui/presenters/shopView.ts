import type { PurchaseOutcome, ShopSnapshot, ShopStatus } from '../../application';
import { canAfford, goldShort, wholeGold, type GoldMovement, type Offer } from '../../domain';
import { plural, type Translator } from '../../i18n';
import { dayMonth } from './dates';
import { waitText } from './syncBanner';

/** The gold in the header card: the whole number shown, and the sentence a screen reader hears. */
export interface ShopGoldView {
	readonly amount: string;
	/** "Your gold: 124 gold". */
	readonly label: string;
}

/** A line under the header card: why nothing can be bought, or that the shop is being read. */
export interface ShopNoteView {
	readonly text: string;
	readonly tone: 'quiet' | 'warning' | 'error';
}

/** The buy button of one item. A held one keeps its focus (aria-disabled) and takes no click. */
export interface ShopBuyView {
	readonly text: string;
	/** "Buy Coffee out for 20 gold": what it buys and its price, in words. */
	readonly ariaLabel: string;
	readonly enabled: boolean;
	/** Why it cannot be bought, shown beside it and given as its description; `null` when it can, or the shop is busy. */
	readonly reason: string | null;
	/** This item is being bought now. */
	readonly busy: boolean;
}

/** One thing for sale. */
export interface ShopItemView {
	/** `reward:<id>` or `offer:<id>`: what the screen hands back when its button is clicked. */
	readonly key: string;
	readonly name: string;
	/** A reward's notes, or why Esdras offers it; `null` when there are none. */
	readonly notes: string | null;
	/** The whole price, "20". */
	readonly price: string;
	/** The price in words, "20 gold". */
	readonly priceLabel: string;
	/** The price as the server or `Shop.md` gives it, what the gold is weighed against (the stall's locks and drawings, S6). */
	readonly cost: number;
	/** An offer's last day, "Until 20 Nov"; `null` for a reward or an offer without one. */
	readonly until: string | null;
	/** `null` when the shop cannot sell (offline, without credentials): the offers are still listed. */
	readonly buy: ShopBuyView | null;
}

export interface ShopSectionView {
	readonly title: string;
	readonly rows: readonly ShopItemView[];
	/** Said in place of the rows when there are none; `null` otherwise. */
	readonly empty: string | null;
}

/** Esdras's offers (M10 S2): a section that also says which rows of `Shop.md` could not be read. */
export interface ShopOffersView extends ShopSectionView {
	readonly unreadable: string | null;
}

/** One movement of the gold: its day, what it was, and the gold it brought or took. */
export interface GoldRowView {
	readonly key: string;
	/** "11 Nov". */
	readonly date: string;
	readonly what: string;
	/** "−20", "+2". */
	readonly gold: string;
	/** "20 gold spent", "2 gold earned". */
	readonly goldLabel: string;
}

/** A list of the purse: the last purchases (M10 S3, S4) or the last movements (M14 H3 S18). */
export interface GoldListView {
	readonly title: string;
	readonly rows: readonly GoldRowView[];
	/** Said in place of the rows when there are none; `null` otherwise. */
	readonly empty: string | null;
}

/** The Shop screen (M10 S1, S4). */
export interface ShopView {
	readonly title: string;
	/** `null` when this device has never known it. */
	readonly gold: ShopGoldView | null;
	readonly note: ShopNoteView | null;
	/** `null` when this device has never known them. */
	readonly rewards: ShopSectionView | null;
	/** `null` while the shop is read; shown offline too, since `Shop.md` is in the vault. */
	readonly offers: ShopOffersView | null;
	/** `null` while the shop is read. */
	readonly purchases: GoldListView | null;
	/** `null` while the shop is read. */
	readonly movements: GoldListView | null;
}

/** The key the screen hands back for the reward `id`. */
export function rewardKey(id: string): string {
	return `reward:${id}`;
}

/** The key the screen hands back for the offer `id`. */
export function offerKey(id: string): string {
	return `offer:${id}`;
}

/** "20 gold", "1 moneda de oro": a whole amount of gold in words. */
export function goldText(gold: number, t: Translator): string {
	return plural(t, 'shop.gold', wholeGold(gold));
}

/**
 * The Shop screen from what the last read found (M10 S1, S2): `shop` is `null` while it is read.
 * `busy` is the key of the item being bought, which holds every other button meanwhile. A reward or
 * an offer dearer than the gold cannot be bought and says how much is missing. Until the server has
 * answered no button is drawn at all, and a note says why: what shows then is what this device remembers.
 */
export function shopView(shop: ShopSnapshot | null, busy: string | null, t: Translator): ShopView {
	const title = t('screen.shop');
	if (shop === null) return { title, gold: null, note: { text: t('shop.loading'), tone: 'quiet' }, rewards: null, offers: null, purchases: null, movements: null };
	const gold = spendableGold(shop);
	return {
		title,
		gold: shop.gold === null ? null : { amount: String(wholeGold(shop.gold)), label: t('shop.gold.aria', { gold: goldText(shop.gold, t) }) },
		note: statusNote(shop.status, t),
		rewards: shop.rewards && {
			title: t('shop.rewards.title'),
			rows: shop.rewards.map((reward) => itemView(rewardKey(reward.id), reward, null, gold, busy, t)),
			empty: shop.rewards.length === 0 ? t('shop.rewards.empty') : null,
		},
		offers: offersView(shop, gold, busy, t),
		purchases: goldList('shop.purchases', shop.purchases, t),
		movements: goldList('shop.movements', shop.movements, t),
	};
}

/** The gold a purchase is weighed against: `null` while the shop cannot sell, whatever this device remembers. */
export function spendableGold({ status, gold }: ShopSnapshot): number | null {
	return status.kind === 'ready' ? gold : null;
}

/** Esdras's open offers; `gold` is `null` when the shop cannot sell, and then they have no button. */
function offersView(shop: ShopSnapshot, gold: number | null, busy: string | null, t: Translator): ShopOffersView {
	const item = (offer: Offer) => ({ name: offer.offer, notes: offer.why, price: offer.price });
	return {
		title: t('shop.offers.title'),
		rows: shop.offers.map((offer) => itemView(offerKey(offer.id), item(offer), offer.until === null ? null : t('shop.until', { date: dayMonth(offer.until, t) }), gold, busy, t)),
		empty: shop.offers.length === 0 ? t('shop.offers.empty') : null,
		unreadable: unreadableText(shop.offersUnreadable, t),
	};
}

function goldList(copy: 'shop.purchases' | 'shop.movements', movements: readonly GoldMovement[] | null, t: Translator): GoldListView {
	const title = t(`${copy}.title`);
	if (movements === null) return { title, rows: [], empty: t(`${copy}.unknown`) };
	return {
		title,
		rows: movements.map((movement, index) => goldRow(movement, String(index), t)),
		empty: movements.length === 0 ? t(`${copy}.empty`) : null,
	};
}

function goldRow(movement: GoldMovement, key: string, t: Translator): GoldRowView {
	const { date, kind, gold } = movement;
	const amount = wholeGold(Math.abs(gold));
	const label = gold > 0 ? 'shop.earned' : kind === 'purchase' ? 'shop.spent' : 'shop.lost';
	return { key, date: dayMonth(date, t), what: movementText(movement, t), gold: `${gold > 0 ? '+' : '−'}${amount}`, goldLabel: plural(t, label, amount) };
}

/** What moved the gold, in the words of the interface: the server says only the name, and "Level 3" in English. */
function movementText({ kind, what, gold, level }: GoldMovement, t: Translator): string {
	switch (kind) {
		case 'task':
			return gold < 0 ? t('shop.movement.task.undone', { what }) : what;
		case 'streak':
			return t(gold < 0 ? 'shop.movement.streak.undone' : 'shop.movement.streak', { what });
		case 'bonus':
			return level === null ? what : t('shop.movement.bonus', { level });
		case 'opening':
			return t('shop.movement.opening', { what });
		default:
			return what;
	}
}

/** "1 row of Dromos/Shop.md could not be read (line 9).", or `null` when every row could. */
export function unreadableText(lines: readonly { readonly path: string; readonly line: number }[], t: Translator): string | null {
	const [first] = lines;
	if (!first) return null;
	return plural(t, 'shop.unreadable', lines.length, { path: first.path, lines: lines.map((line) => line.line).join(', ') });
}

function itemView(key: string, item: { readonly name: string; readonly notes: string | null; readonly price: number }, until: string | null, gold: number | null, busy: string | null, t: Translator): ShopItemView {
	const priceLabel = goldText(item.price, t);
	return { key, name: item.name, notes: item.notes, price: String(wholeGold(item.price)), priceLabel, cost: item.price, until, buy: gold === null ? null : buyView(key, item, priceLabel, gold, busy, t) };
}

function buyView(key: string, item: { readonly name: string; readonly price: number }, priceLabel: string, gold: number, busy: string | null, t: Translator): ShopBuyView {
	const affordable = canAfford(gold, item.price);
	const here = busy === key;
	return {
		text: t(here ? 'shop.buy.busy' : 'shop.buy'),
		ariaLabel: t('shop.buy.aria', { name: item.name, price: priceLabel }),
		enabled: affordable && busy === null,
		reason: affordable || busy !== null ? null : plural(t, 'shop.short', goldShort(gold, item.price)),
		busy: here,
	};
}

function statusNote(status: ShopStatus, t: Translator): ShopNoteView | null {
	switch (status.kind) {
		case 'ready':
			return null;
		case 'reading':
			return { text: t('shop.loading'), tone: 'quiet' };
		case 'not-configured':
			return { text: t('shop.notConfigured'), tone: 'warning' };
		case 'offline':
			return { text: t('shop.offline'), tone: 'warning' };
		case 'rate-limited':
			return { text: t('shop.rateLimited', { wait: waitText(status.retryAfterSeconds, t) }), tone: 'warning' };
		case 'unauthorized':
			return { text: t('shop.unauthorized'), tone: 'error' };
		case 'error':
			return { text: t('shop.error'), tone: 'error' };
	}
}

/** The confirmation of a purchase (M10 S1): it names the item, its price and the gold left after it. */
export interface PurchaseConfirmView {
	/** The confirmation's accessible name. */
	readonly label: string;
	readonly title: string;
	readonly lines: readonly { readonly term: string; readonly value: string }[];
	/** A sentence under them, when there is more to know. */
	readonly note?: string;
	/** The primary choice; Cancel takes the focus, so a double Enter never buys (L8). */
	readonly confirm: string;
	readonly cancel: string;
}

export function purchaseConfirmView(item: { readonly name: string; readonly price: number }, gold: number, t: Translator): PurchaseConfirmView {
	return {
		label: t('shop.confirm.aria'),
		title: t('shop.confirm.title', { name: item.name }),
		lines: [
			{ term: t('shop.confirm.price'), value: goldText(item.price, t) },
			{ term: t('shop.confirm.left'), value: goldText(gold - item.price, t) },
		],
		confirm: t('shop.confirm.buy'),
		cancel: t('shop.confirm.cancel'),
	};
}

/**
 * The toast after a purchase (M10 S1): what was bought and the gold left, or why nothing was.
 * Without an answer it cannot say whether the gold was taken, so it says to look. `null` for a click that came while another purchase ran.
 */
export function purchaseMessage(outcome: PurchaseOutcome, t: Translator): string | null {
	switch (outcome.kind) {
		case 'busy':
			return null;
		case 'bought':
			return t('shop.bought', { name: outcome.item.name, gold: goldText(outcome.gold, t) });
		case 'already-bought':
			return t('shop.alreadyBought', { name: outcome.item.name });
		case 'gone':
			return t('shop.gone', { name: outcome.item.name });
		case 'too-dear':
			return t('shop.tooDear', { name: outcome.item.name, price: goldText(outcome.item.price, t), gold: goldText(outcome.gold, t) });
		case 'failed':
			switch (outcome.status.kind) {
				case 'offline':
					return t('shop.failed.offline');
				case 'unauthorized':
					return t('shop.failed.unauthorized');
				case 'rate-limited':
					return t('shop.failed.rateLimited', { wait: waitText(outcome.status.retryAfterSeconds, t) });
				case 'error':
					return t('shop.failed.error');
			}
	}
}
