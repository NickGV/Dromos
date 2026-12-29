import { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { BuyWare, LoadSceneArt, LoadShop, PurchaseOutcome, ShopSnapshot, Ware } from '../../application';
import type { Language } from '../../i18n';
import { useT } from '../i18n';
import { ShopConfirm } from '../organisms/ShopConfirm';
import { ShopScreen } from '../organisms/ShopScreen';
import type { DayPeriod } from '../presenters/dayPeriod';
import { scenePaintingView } from '../presenters/sceneArtView';
import { offerKey, purchaseConfirmView, purchaseMessage, rewardKey } from '../presenters/shopView';
import { NO_CHOICE, stallView, type ShopTab, type StallChoice, type WareTab } from '../presenters/stallView';
import type { CardModal } from './LibraryPanel';
import { askToConfirm, buyAfterConfirming, shopAfter, type OpenCard } from './shopActions';

/** What the Shop needs from the application layer; built in `src/composition`. */
export interface ShopDeps {
	/** Reads the gold, the rewards, the offers and the purchases; never rejects. */
	readonly loadShop: Pick<LoadShop, 'execute'>;
	/** Buys a reward or one of Esdras's offers; never rejects. Called only after the purchase is confirmed. */
	readonly buyWare: Pick<BuyWare, 'execute'>;
	/** Opens the confirmation in a card over the workspace. */
	readonly openCard: OpenCard;
	/** Shows a brief toast: what a purchase did. */
	readonly notify: (message: string) => void;
	/** The user's paintings, the stall's among them, from the vault (shop-art S1); never throws. */
	readonly sceneArt: Pick<LoadSceneArt, 'execute'>;
}

export interface ShopPanelProps {
	readonly deps: ShopDeps;
	/** The interface language, for the confirmation, which opens outside the view. */
	readonly language: Language;
	/** The home's sync counter: each bump after the first read, Sync was selected, and the shop is read again. */
	readonly syncKey: number;
	/** The time of day the stall's sky shows (M10 S6). */
	readonly period?: DayPeriod;
}

/**
 * Container of the Shop screen (M10 S1, S2, S4, S6): reads the gold, the rewards, Esdras's offers and
 * the purse when the screen opens and on each Sync, never on a timer. It keeps which tab is open and
 * which ware is chosen in each, for this visit only; choosing a tile only shows it in the detail
 * panel, and on a phone, where the panel is under the tiles, brings the panel into view. Buy, a
 * reward's or an offer's, opens the confirmation; only its primary choice buys, and one purchase
 * runs at a time. When the card closes, the focus goes back to Buy. The outcome is a toast; the shop
 * shows at once what it changed, and is then read again. Leaving the screen closes an open
 * confirmation, which buys nothing. As the screen opens it shows what this device remembers. The stall's paintings are read with the shop (shop-art S1).
 * Memoized (perf S5): its props are the deps, the language, the sync counter and the period, so the home's
 * 30 s tick leaves the stall alone.
 */
export const ShopPanel = memo(function ShopPanel({ deps, language, syncKey, period = 'day' }: ShopPanelProps) {
	const t = useT();
	const idPrefix = `dromos-shop-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
	const [shop, setShop] = useState<ShopSnapshot | null>(null);
	const [busy, setBusy] = useState<string | null>(null);
	const [choice, setChoice] = useState<StallChoice>(NO_CHOICE);
	const acting = useRef(false);
	const mounted = useRef(false);
	/** Counts the reads, so one overtaken by a later read is not shown. */
	const reads = useRef(0);
	const seenSyncKey = useRef(syncKey);
	const card = useRef<CardModal | null>(null);
	const body = useRef<HTMLDivElement>(null);
	// The stall's paintings, read when the screen opens and again on each Sync, as the Library's (own-art S4).
	const [art, setArt] = useState(() => deps.sceneArt.execute());
	const stallPainting = useMemo(() => scenePaintingView(art.shop), [art.shop]);

	const reload = useCallback(async (): Promise<void> => {
		const turn = (reads.current += 1);
		const isLatest = (): boolean => mounted.current && turn === reads.current;
		// A shop already shown stays until the new one arrives.
		const next = await deps.loadShop.execute((remembered) => {
			if (isLatest()) setShop((current) => current ?? remembered);
		});
		if (isLatest()) setShop(next);
	}, [deps]);

	useEffect(() => {
		mounted.current = true;
		void reload();
		return () => {
			mounted.current = false;
			card.current?.close();
		};
	}, [reload]);

	// Sync on the plaque reads the shop again, with the rest of the game.
	useEffect(() => {
		if (seenSyncKey.current === syncKey) return;
		seenSyncKey.current = syncKey;
		setArt(deps.sceneArt.execute());
		void reload();
	}, [deps, syncKey, reload]);

	const settle = (outcome: PurchaseOutcome | null): void => {
		if (outcome === null || !mounted.current) return;
		const message = purchaseMessage(outcome, t);
		if (message) deps.notify(message);
		if (outcome.kind === 'busy') return;
		setShop((current) => current && shopAfter(current, outcome));
		void reload();
	};

	const buy = (key: string): void => {
		const gold = shop?.gold ?? null;
		const reward = shop?.rewards?.find((candidate) => rewardKey(candidate.id) === key);
		const offer = shop?.offers.find((candidate) => offerKey(candidate.id) === key);
		const ware: Ware | null = reward ? { kind: 'reward', reward } : offer ? { kind: 'offer', offer } : null;
		if (acting.current || gold === null || ware === null) return;
		acting.current = true;
		const trigger = buttonFor(body.current, key);
		const confirm = purchaseConfirmView(ware.kind === 'reward' ? ware.reward : { name: ware.offer.offer, price: ware.offer.price }, gold, t);
		void buyAfterConfirming(
			async () => {
				const yes = await askToConfirm(deps.openCard, { label: confirm.label, lang: language, className: 'dromos-confirm-modal' }, (answer) => <ShopConfirm view={confirm} answer={answer} />, (opened) => (card.current = opened));
				card.current = null;
				// The card is closed: the focus goes back to the button that opened it.
				if (trigger?.isConnected) trigger.focus({ preventScroll: true });
				return yes;
			},
			() => {
				if (mounted.current) setBusy(key);
				return deps.buyWare.execute(ware, gold);
			},
		).then((outcome) => {
			acting.current = false;
			if (mounted.current) setBusy(null);
			settle(outcome);
		});
	};

	const pickTab = (tab: ShopTab): void => setChoice((current) => ({ ...current, tab }));

	const choose = (tab: WareTab, key: string): void => {
		setChoice((current) => ({ ...current, chosen: { ...current.chosen, [tab]: key } }));
		// Drawn under the tiles on a phone, the panel comes into view once React has drawn the ware in it:
		// a click's update is committed before the next task.
		const view = body.current?.ownerDocument.defaultView;
		view?.setTimeout(() => showDetail(body.current, tab), 0);
	};

	return (
		<div className="dromos-shop-frame" ref={body}>
			<ShopScreen view={stallView(shop, busy, choice, t)} period={period} painting={stallPainting} onBuy={buy} onTab={pickTab} onChoose={choose} idPrefix={idPrefix} />
		</div>
	);
});

/**
 * Brings the detail panel of `tab` into view when it is drawn under its tiles (a phone) and not
 * whole on screen; beside the tiles it is already in view. Smooth unless motion is reduced.
 */
function showDetail(root: HTMLElement | null, tab: WareTab): void {
	const panel = root?.querySelector<HTMLElement>(`.dromos-stall-panel.is-${tab}`);
	const tiles = panel?.querySelector<HTMLElement>('.dromos-wares');
	const detail = panel?.querySelector<HTMLElement>('.dromos-ware-detail');
	if (!tiles || !detail || detail.getBoundingClientRect().top <= tiles.getBoundingClientRect().top + 1) return;
	const reduce = detail.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
	detail.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
}

/** The buy button of the item `key` inside `root`, to give it the focus back. */
function buttonFor(root: HTMLElement | null, key: string): HTMLElement | null {
	return Array.from(root?.querySelectorAll<HTMLElement>('[data-shop-key]') ?? []).find((element) => element.dataset.shopKey === key) ?? null;
}
