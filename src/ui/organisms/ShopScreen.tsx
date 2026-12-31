import type { KeyboardEvent } from 'react';
import { Coin } from '../atoms/Coin';
import { SceneLayers } from '../atoms/SceneLayers';
import { StallArt } from '../atoms/StallArt';
import { WareArt, WareLock } from '../atoms/WareArt';
import type { DayPeriod } from '../presenters/dayPeriod';
import type { ScenePaintingView } from '../presenters/sceneArtView';
import type { GoldListView } from '../presenters/shopView';
import { nextTab, type GoldTab, type ShopTab, type StallTabView, type StallView, type WareDetailView, type WaresView, type WareTab, type WareTileView } from '../presenters/stallView';
import { ScreenHeader } from './ScreenHeader';

export interface ShopScreenProps {
	readonly view: StallView;
	/** The time of day the stall's sky shows; the stylesheet sets its colors from it. */
	readonly period?: DayPeriod;
	/** The user's paintings of the stall from the vault (shop-art S1, S2); absent or `null`, the drawing shows. */
	readonly painting?: ScenePaintingView | null;
	/** Buy was clicked: the key of the chosen ware. A held Buy calls nothing. */
	readonly onBuy: (key: string) => void;
	/** A tab was picked, by a click or a key. */
	readonly onTab: (tab: ShopTab) => void;
	/** A tile was clicked: it chooses the ware for the detail panel and buys nothing. */
	readonly onChoose: (tab: WareTab, key: string) => void;
	/** The button of a new reward was clicked (H3 S17). */
	readonly onAdd: () => void;
	/** Delete was clicked: the key of the chosen reward. A held Delete calls nothing. */
	readonly onDelete: (key: string) => void;
	/** Starts the ids of the tabs, their panels and the lines that describe Buy, unique to this screen. */
	readonly idPrefix?: string;
}

/**
 * The Shop as a stall of the era (M10 S1, S2, S4, S6): its header card, "Shop", then the stall, the
 * merchant behind his counter with the gold on a coin plaque hung at its corner, and on the counter
 * below it a note when the shop cannot sell (offline, without credentials) or is being read, then the
 * tabs: the user's rewards, Esdras's offers, the last purchases and the movements of the gold. A tab of wares holds a
 * grid of tiles, each the ware's drawing, name and price, locked with the gold it lacks when the gold
 * cannot reach it, and the detail panel of the chosen one: drawn large, with its notes or Esdras's
 * why and last day, its price, the gold left after it, and Buy, which names what it buys and its
 * price. Buy dearer than the gold stays focusable but held, described by how much is missing. Every
 * tab panel stays in the page, hidden but the chosen one. Offline the offers, the purchases and
 * the movements show, with no Buy. Every amount is words for screen readers; the drawings are skipped. The stall shows the
 * user's painting of it from the vault in each theme that has one (shop-art S1, S2), the plaque over it.
 */
export function ShopScreen({ view, period = 'day', painting = null, onBuy, onTab, onChoose, onAdd, onDelete, idPrefix = 'dromos-shop' }: ShopScreenProps) {
	const does: WareActions = { onBuy, onChoose, onAdd, onDelete };
	const selected = view.tabs.find((tab) => tab.selected)?.id ?? null;
	return (
		<div className="dromos-shop">
			<ScreenHeader title={view.title} />
			<div className="dromos-stall-frame">
				<SceneLayers scene="shop" className={view.offline ? 'dromos-stall is-offline' : 'dromos-stall'} period={period} drawing={<StallArt />} painting={painting}>
					{view.gold ? (
						<p className="dromos-stall-plaque">
							<span className="dromos-visually-hidden">{view.gold.label}</span>
							<Coin size={22} />
							<span className="dromos-stall-plaque-amount" aria-hidden="true">
								{view.gold.amount}
							</span>
						</p>
					) : null}
				</SceneLayers>
				<div className="dromos-stall-counter">
					{view.note ? <p className={`dromos-panel dromos-shop-note is-${view.note.tone}`}>{view.note.text}</p> : null}
					{view.tabs.length > 0 ? tabList(view, onTab, idPrefix) : null}
					{view.rewards ? waresPanel(view.rewards, selected === 'rewards', does, idPrefix) : null}
					{view.offers ? waresPanel(view.offers, selected === 'offers', does, idPrefix) : null}
					{view.purchases ? goldPanel('purchases', view.purchases, selected === 'purchases', idPrefix) : null}
					{view.movements ? goldPanel('movements', view.movements, selected === 'movements', idPrefix) : null}
				</div>
			</div>
		</div>
	);
}

function tabId(idPrefix: string, tab: ShopTab): string {
	return `${idPrefix}-tab-${tab}`;
}

function panelId(idPrefix: string, tab: ShopTab): string {
	return `${idPrefix}-panel-${tab}`;
}

/**
 * The tabs (WAI-ARIA tabs, automatic activation): only the chosen one is in the Tab order; the arrow
 * keys, Home and End move to another, choose it and give it the focus.
 */
function tabList(view: StallView, onTab: (tab: ShopTab) => void, idPrefix: string) {
	const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
		const next = nextTab(view.tabs, event.key);
		if (next === null) return;
		event.preventDefault();
		onTab(next);
		event.currentTarget.querySelector<HTMLElement>(`[data-tab="${next}"]`)?.focus();
	};
	return (
		<div className="dromos-stall-tabs" role="tablist" aria-label={view.tabsLabel} onKeyDown={onKeyDown}>
			{view.tabs.map((tab: StallTabView) => (
				<button
					key={tab.id}
					type="button"
					role="tab"
					id={tabId(idPrefix, tab.id)}
					className="dromos-stall-tab"
					aria-selected={tab.selected}
					aria-controls={panelId(idPrefix, tab.id)}
					tabIndex={tab.selected ? 0 : -1}
					data-tab={tab.id}
					aria-label={tab.label}
					onClick={() => onTab(tab.id)}
				>
					<span className="dromos-stall-tab-long">{tab.label}</span>
					<span className="dromos-stall-tab-short">{tab.short}</span>
				</button>
			))}
		</div>
	);
}

type WareActions = Pick<ShopScreenProps, 'onBuy' | 'onChoose' | 'onAdd' | 'onDelete'>;

function waresPanel(view: WaresView, shown: boolean, { onBuy, onChoose, onAdd, onDelete }: WareActions, idPrefix: string) {
	const add = view.add ? (
		<button type="button" className="dromos-ware-new" data-reward-add onClick={onAdd}>
			{view.add}
		</button>
	) : null;
	const unreadable = view.unreadable ? <p className="dromos-shop-unreadable is-note">{view.unreadable}</p> : null;
	return (
		<div role="tabpanel" id={panelId(idPrefix, view.tab)} aria-labelledby={tabId(idPrefix, view.tab)} hidden={!shown} className={`dromos-stall-panel is-${view.tab}`}>
			{view.empty ? (
				<>
					<p className="dromos-panel dromos-shop-empty">{view.empty}</p>
					{add}
				</>
			) : (
				<>
					<ul className="dromos-panel dromos-wares">
						{view.tiles.map((tile) => (
							<li key={tile.key}>{wareTile(tile, view.tab, onChoose)}</li>
						))}
						{add ? <li>{add}</li> : null}
					</ul>
					{view.detail ? wareDetail(view.detail, onBuy, onDelete, `${idPrefix}-${view.tab}`) : null}
				</>
			)}
			{unreadable}
		</div>
	);
}

/** One ware: a button that chooses it, pressed while it is in the detail panel; its name says it all. */
function wareTile(tile: WareTileView, tab: WareTab, onChoose: (tab: WareTab, key: string) => void) {
	const classes = ['dromos-ware', `is-${tile.object}`, tile.locked ? 'is-locked' : null].filter(Boolean).join(' ');
	return (
		<button type="button" className={classes} aria-pressed={tile.pressed} aria-label={tile.ariaLabel} data-ware-key={tile.key} onClick={() => onChoose(tab, tile.key)}>
			<span className="dromos-ware-shelf">
				<WareArt object={tile.object} />
				{tile.locked ? <WareLock /> : null}
			</span>
			<span className="dromos-ware-name" aria-hidden="true">
				{tile.name}
			</span>
			<span className="dromos-ware-price" aria-hidden="true">
				<Coin size={14} />
				{tile.price}
			</span>
			{tile.missing ? (
				<span className="dromos-ware-missing" aria-hidden="true">
					{tile.missing}
				</span>
			) : null}
		</button>
	);
}

/** The chosen ware, labelled by its name: drawn large, its words, its price, the gold left after it, Buy, and Delete for a reward. */
function wareDetail(detail: WareDetailView, onBuy: (key: string) => void, onDelete: (key: string) => void, idPrefix: string) {
	const nameId = `${idPrefix}-detail`;
	const reasonId = `${idPrefix}-reason`;
	const buy = detail.buy;
	const classes = ['dromos-btn dromos-shop-buy-button', buy && (buy.enabled || buy.busy) ? 'is-primary' : 'is-unavailable'].join(' ');
	return (
		<section className="dromos-panel dromos-ware-detail" aria-labelledby={nameId}>
			<div className="dromos-ware-detail-art">
				<WareArt object={detail.object} />
			</div>
			<div className="dromos-ware-detail-words">
				<h3 className="dromos-ware-detail-name" id={nameId}>
					{detail.name}
				</h3>
				{detail.notes ? <p className="dromos-ware-detail-notes">{detail.notes}</p> : null}
				{detail.until ? <p className="dromos-shop-item-until">{detail.until}</p> : null}
			</div>
			<dl className="dromos-ware-detail-lines">
				{detail.lines.map((line) => (
					<div key={line.term} className="dromos-shop-confirm-line">
						<dt>{line.term}</dt>
						<dd className="dromos-shop-confirm-value">{line.value}</dd>
					</div>
				))}
			</dl>
			{detail.reason ? (
				<p className="dromos-shop-reason" id={reasonId}>
					{detail.reason}
				</p>
			) : null}
			{buy ? (
				<button
					type="button"
					className={classes}
					data-shop-key={detail.key}
					aria-label={buy.ariaLabel}
					aria-disabled={buy.enabled ? undefined : true}
					aria-busy={buy.busy ? true : undefined}
					aria-describedby={detail.reason ? reasonId : undefined}
					onClick={buy.enabled ? () => onBuy(detail.key) : undefined}
				>
					{buy.text}
				</button>
			) : null}
			{detail.remove ? (
				<button type="button" className="dromos-btn is-small dromos-ware-delete" data-reward-delete={detail.key} aria-label={detail.remove.ariaLabel} aria-disabled={detail.remove.enabled ? undefined : true} onClick={detail.remove.enabled ? () => onDelete(detail.key) : undefined}>
					{detail.remove.text}
				</button>
			) : null}
		</section>
	);
}

function goldPanel(tab: GoldTab, view: GoldListView, shown: boolean, idPrefix: string) {
	return (
		<div role="tabpanel" id={panelId(idPrefix, tab)} aria-labelledby={tabId(idPrefix, tab)} hidden={!shown} tabIndex={0} className={`dromos-stall-panel is-${tab}`}>
			<div className="dromos-panel dromos-shop-ledger">
				{view.empty ? <p className="dromos-shop-ledger-empty">{view.empty}</p> : null}
				{view.rows.length > 0 ? (
					<ul className="dromos-shop-purchase-list">
						{view.rows.map((row) => (
							<li key={row.key} className="dromos-shop-purchase">
								<span className="dromos-shop-purchase-day">{row.date}</span>
								<span className="dromos-shop-purchase-what">{row.what}</span>
								<span className="dromos-shop-purchase-gold">
									<span aria-hidden="true">{row.gold}</span>
									<span className="dromos-visually-hidden">{row.goldLabel}</span>
								</span>
							</li>
						))}
					</ul>
				) : null}
			</div>
		</div>
	);
}
