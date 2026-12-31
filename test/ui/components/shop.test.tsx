import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ShopSnapshot } from '../../../src/application';
import { NO_SCENE_ART, type ScenePainting } from '../../../src/domain';
import { createTranslator } from '../../../src/i18n';
import { HomeScreen } from '../../../src/ui/containers/HomeScreen';
import { focusOnDraw } from '../../../src/ui/organisms/cardEvents';
import { ShopConfirm } from '../../../src/ui/organisms/ShopConfirm';
import { ShopScreen, type ShopScreenProps } from '../../../src/ui/organisms/ShopScreen';
import { sceneArtView } from '../../../src/ui/presenters/sceneArtView';
import { purchaseConfirmView } from '../../../src/ui/presenters/shopView';
import { NO_CHOICE, stallView, type StallChoice } from '../../../src/ui/presenters/stallView';
import { aReward } from '../../fakes/rewards';
import { elementsOf } from './elements';
import { homeDeps, noop } from './homeDeps';

const en = createTranslator('en');
const es = createTranslator('es');

const COFFEE = aReward('r-coffee', 'Coffee out', 20, { notes: 'At the corner café' });
const BOOK = aReward('r-book', 'A new book', 175);
const READY: ShopSnapshot = { status: { kind: 'ready' }, gold: 124.62, rewards: [COFFEE, BOOK], purchases: [], movements: [], offers: [], offersUnreadable: [] };

const screen = (shop: ShopSnapshot | null, busy: string | null = null, t = en, choice: StallChoice = NO_CHOICE) => renderToStaticMarkup(<ShopScreen view={stallView(shop, busy, choice, t)} onBuy={noop} onTab={noop} onChoose={noop} onAdd={noop} onDelete={noop} />);

/** The screen's tree, its components not called, so a test reaches its buttons' handlers. */
const treeOf = (shop: ShopSnapshot, handlers: Partial<Pick<ShopScreenProps, 'onBuy' | 'onTab' | 'onChoose' | 'onAdd' | 'onDelete'>> = {}, choice: StallChoice = NO_CHOICE) =>
	elementsOf(ShopScreen({ view: stallView(shop, null, choice, en), onBuy: noop, onTab: noop, onChoose: noop, onAdd: noop, onDelete: noop, ...handlers }));

/** Every `<button>` as its opening tag and its text. */
const buttons = (html: string): { tag: string; text: string }[] => [...html.matchAll(/(<button[^>]*>)(.*?)<\/button>/g)].map((match) => ({ tag: match[1] ?? '', text: (match[2] ?? '').replace(/<[^>]+>/g, '') }));
const attribute = (tag: string, name: string): string | undefined => new RegExp(`${name}="([^"]*)"`).exec(tag)?.[1];
/** The tiles of the panel shown, as their opening tags. */
const tiles = (html: string) => buttons(shownPanels(html)).filter(({ tag }) => tag.includes('dromos-ware ') || tag.includes('dromos-ware"'));
/** The Buy buttons of the panel shown. */
const buyButtons = (html: string) => buttons(shownPanels(html)).filter(({ tag }) => tag.includes('data-shop-key'));
/** The markup of the tab panels that are not hidden. */
const shownPanels = (html: string): string =>
	html
		.split(/(?=<div role="tabpanel")/)
		.filter((part) => part.startsWith('<div role="tabpanel"') && !/^<div role="tabpanel"[^>]*hidden=""/.test(part))
		.join('');

describe('ShopScreen: the stall (M10 S1, S4, S6)', () => {
	it('opens with its header card, "Shop", and the gold on a coin plaque hung in the stall, named in words', () => {
		const html = screen(READY);

		expect(html).toMatch(/^<div class="dromos-shop"><header class="dromos-sign dromos-screen-header"><h2[^>]*data-screen-heading="true">Shop<\/h2><\/header>/);
		expect(html).toMatch(/<p class="dromos-stall-plaque"><span class="dromos-visually-hidden">Your gold: 124 gold<\/span>/);
		expect(html).toMatch(/<span class="dromos-stall-plaque-amount" aria-hidden="true">124<\/span>/);
		expect(html).not.toContain('124.62');
	});

	it('draws the stall for the time of day as a picture screen readers skip, and still and faded offline', () => {
		const html = renderToStaticMarkup(<ShopScreen view={stallView(READY, null, NO_CHOICE, en)} period="dusk" onBuy={noop} onTab={noop} onChoose={noop} onAdd={noop} onDelete={noop} />);

		expect(html).toMatch(
			/<div class="dromos-library-scene is-shop dromos-stall" data-scene="shop" data-period="dusk"><div class="dromos-scene-layer is-background" data-layer="background" aria-hidden="true"><\/div><div class="dromos-scene-layer is-drawing" data-layer="drawing" aria-hidden="true"><svg class="dromos-stall-art[^"]*"[^>]*aria-hidden="true"/,
		);
		expect(screen({ ...READY, status: { kind: 'offline' }, gold: null, rewards: null })).toContain('<div class="dromos-library-scene is-shop dromos-stall is-offline" data-scene="shop" data-period="day">');
	});

	it("puts the tabs in a real tab list, each controlling its panel, the user's rewards shown first and the others hidden", () => {
		const html = screen(READY);
		const tabs = buttons(html).filter(({ tag }) => tag.includes('role="tab"'));

		expect(html).toContain('<div class="dromos-stall-tabs" role="tablist" aria-label="The stall">');
		expect(tabs.map(({ tag }) => [attribute(tag, 'aria-label'), attribute(tag, 'aria-selected'), attribute(tag, 'tabindex')])).toEqual([
			['Your rewards', 'true', '0'],
			['Esdras&#x27;s offers', 'false', '-1'],
			['Last purchases', 'false', '-1'],
			['Gold movements', 'false', '-1'],
		]);
		expect(html).toContain('<span class="dromos-stall-tab-long">Your rewards</span><span class="dromos-stall-tab-short">Rewards</span>');
		for (const { tag } of tabs) {
			const panel = attribute(tag, 'aria-controls') ?? '';
			expect(html).toMatch(new RegExp(`<div role="tabpanel" id="${panel}" aria-labelledby="${attribute(tag, 'id') ?? ''}"`));
		}
		expect(html.match(/<div role="tabpanel"[^>]*hidden=""/g)).toHaveLength(3);
	});

	it('shows the tab the user chose and hands a tab its click', () => {
		const chosen: string[] = [];
		const tab = treeOf(READY, { onTab: (id) => chosen.push(id) }).filter((element) => element.props.role === 'tab')[2];
		(tab?.props.onClick as () => void)();

		expect(chosen).toEqual(['purchases']);
		expect(shownPanels(screen(READY, null, en, { tab: 'purchases', chosen: {} }))).toContain('Nothing bought yet.');
	});

	it('moves along the tabs with the arrow keys and gives the focus to the tab it moves to', () => {
		const chosen: string[] = [];
		const focused: string[] = [];
		const list = treeOf(READY, { onTab: (id) => chosen.push(id) }).find((element) => element.props.role === 'tablist');
		const keyDown = list?.props.onKeyDown as (event: unknown) => void;
		const event = (key: string) => ({ key, preventDefault: noop, currentTarget: { querySelector: (selector: string) => ({ focus: () => focused.push(selector) }) } });

		keyDown(event('ArrowRight'));
		keyDown(event('End'));
		keyDown(event('Tab'));

		expect(chosen).toEqual(['offers', 'movements']);
		expect(focused).toEqual(['[data-tab="offers"]', '[data-tab="movements"]']);
	});

	it('lists the rewards as tiles, each a button named by its ware, its price and whether it can be bought, the first affordable pressed', () => {
		const html = screen(READY);

		expect(tiles(html).map(({ tag }) => [attribute(tag, 'aria-label'), attribute(tag, 'aria-pressed')])).toEqual([
			['Coffee out, 20 gold, can be bought', 'true'],
			['A new book, 175 gold, you need 51 more gold', 'false'],
		]);
	});

	it("draws each tile's object and, out of reach, a lock and how much gold is missing", () => {
		const [coffee, book] = tiles(screen(READY));

		expect(coffee?.tag).toContain('class="dromos-ware is-figs"');
		expect(book?.tag).toContain('class="dromos-ware is-chest is-locked"');
		expect(screen(READY)).toMatch(/<span class="dromos-ware-missing" aria-hidden="true">51 more<\/span>/);
	});

	it('gives a tile its tab and key to choose it, and buys nothing', () => {
		const chosen: string[] = [];
		const bought: string[] = [];
		const book = treeOf(READY, { onChoose: (tab, key) => chosen.push(`${tab} ${key}`), onBuy: (key) => bought.push(key) }).find((element) => element.props['data-ware-key'] === 'reward:r-book');
		(book?.props.onClick as () => void)();

		expect(chosen).toEqual(['rewards reward:r-book']);
		expect(bought).toEqual([]);
	});

	it('shows the chosen ware in a detail panel labelled by its name: its notes, its price, the gold left after it, and Buy naming what it buys and its price', () => {
		const html = screen(READY);
		const detail = /<section class="dromos-panel dromos-ware-detail" aria-labelledby="([^"]*)">/.exec(shownPanels(html));

		expect(detail).not.toBeNull();
		expect(shownPanels(html)).toContain(`<h3 class="dromos-ware-detail-name" id="${detail?.[1] ?? ''}">Coffee out</h3>`);
		expect(shownPanels(html)).toContain('At the corner café');
		expect(shownPanels(html)).toMatch(/Price<\/dt><dd[^>]*>20 gold<\/dd>/);
		expect(shownPanels(html)).toMatch(/Gold left after<\/dt><dd[^>]*>104 gold<\/dd>/);
		expect(buyButtons(html).map(({ tag, text }) => [attribute(tag, 'aria-label'), text])).toEqual([['Buy Coffee out for 20 gold', 'Buy']]);
	});

	it('holds Buy of a reward dearer than the gold, focusable, with the reason as its description', () => {
		const html = screen(READY, null, en, { tab: null, chosen: { rewards: 'reward:r-book' } });
		const [buy] = buyButtons(html);

		expect(buy?.tag).toContain('aria-disabled="true"');
		const described = attribute(buy?.tag ?? '', 'aria-describedby') ?? '';
		expect(described).not.toBe('');
		expect(html).toContain(`id="${described}">You need 51 more gold</p>`);
		expect(buyButtons(screen(READY))[0]?.tag).not.toContain('aria-disabled');
	});

	it('gives the click of an available Buy the key of its reward, and none to a held one', () => {
		const clicked: string[] = [];
		const buyOf = (choice: StallChoice) => treeOf(READY, { onBuy: (key) => clicked.push(key) }, choice).find((element) => element.props['data-shop-key'] === choice.chosen.rewards);

		(buyOf({ tab: null, chosen: { rewards: 'reward:r-coffee' } })?.props.onClick as () => void)();
		expect(buyOf({ tab: null, chosen: { rewards: 'reward:r-book' } })?.props.onClick).toBeUndefined();
		expect(clicked).toEqual(['reward:r-coffee']);
	});

	it('says offline that nothing can be bought, and draws no Buy', () => {
		const html = screen({ status: { kind: 'offline' }, gold: null, rewards: null, purchases: [], movements: [], offers: [], offersUnreadable: [] });

		expect(html).toContain('Your server cannot be reached, so nothing can be bought now. Select Sync to try again.');
		expect(buttons(html).filter(({ tag }) => tag.includes('data-shop-key'))).toEqual([]);
		expect(html).not.toContain('Your gold');
	});

	it('says while reading that it is reading, and draws no tabs', () => {
		const html = screen(null);

		expect(html).toContain('Reading your gold and rewards…');
		expect(html).not.toContain('role="tablist"');
	});

	it('says in a sentence when Habitica has no rewards, with no tiles and no detail', () => {
		const html = screen({ ...READY, rewards: [] });

		expect(shownPanels(html)).toContain('You have no rewards yet.');
		expect(tiles(html)).toEqual([]);
		expect(shownPanels(html)).not.toContain('dromos-ware-detail');
	});

	it('speaks Spanish', () => {
		const html = screen(READY, null, es);

		expect(html).toMatch(/<h2[^>]*>Tienda<\/h2>/);
		expect(html).toContain('Tu oro: 124 monedas de oro');
		expect(buyButtons(html)[0]?.tag).toContain('aria-label="Comprar Coffee out por 20 monedas de oro"');
		expect(attribute(tiles(html)[1]?.tag ?? '', 'aria-label')).toBe('A new book, 175 monedas de oro, te faltan 51 monedas de oro');
	});
});

describe("ShopScreen: Esdras's offers (M10 S2)", () => {
	const OFFERS: ShopSnapshot = { ...READY, offers: [{ id: 'book-week', offer: 'A book of the week', price: 40, why: 'Five days of reading in a row', until: '2026-11-20' }] };
	const ON_OFFERS: StallChoice = { tab: 'offers', chosen: {} };

	it('shows them in their tab, the chosen one with its why, its last day and a Buy naming it and its price', () => {
		const html = screen(OFFERS, null, en, ON_OFFERS);

		expect(shownPanels(html)).toContain('Five days of reading in a row');
		expect(shownPanels(html)).toContain('<p class="dromos-shop-item-until">Until 20 Nov</p>');
		expect(buyButtons(html).map(({ tag }) => attribute(tag, 'aria-label'))).toEqual(['Buy A book of the week for 40 gold']);
	});

	it('hands the click the key of the offer', () => {
		const clicked: string[] = [];
		const offer = treeOf({ ...OFFERS, rewards: [] }, { onBuy: (key) => clicked.push(key) }, ON_OFFERS).find((element) => element.props['data-shop-key'] === 'offer:book-week');

		(offer?.props.onClick as () => void)();
		expect(clicked).toEqual(['offer:book-week']);
	});

	it('shows them offline, opened on their tab, with no Buy', () => {
		const html = screen({ ...OFFERS, status: { kind: 'offline' }, gold: null, rewards: null });

		expect(shownPanels(html)).toContain('A book of the week');
		expect(buttons(html).filter(({ tag }) => tag.includes('data-shop-key'))).toEqual([]);
	});

	it("says in a sentence when Esdras has none, and which rows of Shop.md it could not read", () => {
		const html = screen({ ...READY, offersUnreadable: [{ path: 'Dromos/Shop.md', line: 7, text: '| x |' }] }, null, en, ON_OFFERS);

		expect(shownPanels(html)).toContain('Esdras has no offers right now.');
		expect(shownPanels(html)).toContain('1 row of Dromos/Shop.md could not be read (line 7).');
	});
});

describe('ShopScreen: the last purchases (M10 S3, S4)', () => {
	const ON_PURCHASES: StallChoice = { tab: 'purchases', chosen: {} };

	it('lists them as journal lines in their tab, the gold they took in words for screen readers', () => {
		const html = screen({ ...READY, purchases: [{ date: '2026-11-11', kind: 'purchase', what: 'Coffee out', gold: -20, level: null, offer: null }] }, null, en, ON_PURCHASES);

		expect(shownPanels(html)).toMatch(/<li class="dromos-shop-purchase"><span class="dromos-shop-purchase-day">11 Nov<\/span><span class="dromos-shop-purchase-what">Coffee out<\/span><span class="dromos-shop-purchase-gold"><span aria-hidden="true">−20<\/span><span class="dromos-visually-hidden">20 gold spent<\/span><\/span><\/li>/);
	});

	it('says when nothing was bought yet', () => {
		const html = screen(READY, null, en, ON_PURCHASES);

		expect(shownPanels(html)).toContain('Nothing bought yet.');
	});
});

describe('ShopScreen: the movements of gold (M14 H3 S18)', () => {
	const ON_MOVEMENTS: StallChoice = { tab: 'movements', chosen: {} };

	it('lists them in their own tab, what came in and what left', () => {
		const html = screen({ ...READY, movements: [{ date: '2026-11-11', kind: 'task', what: 'Call the bank', gold: 2, level: null }, { date: '2026-11-10', kind: 'purchase', what: 'A film', gold: -4, level: null }] }, null, en, ON_MOVEMENTS);
		const shown = shownPanels(html);

		expect(shown).toMatch(/aria-labelledby="[^"]*-tab-movements"/);
		expect(shown).toMatch(/<span class="dromos-shop-purchase-what">Call the bank<\/span><span class="dromos-shop-purchase-gold"><span aria-hidden="true">\+2<\/span><span class="dromos-visually-hidden">2 gold earned<\/span>/);
		expect(shown).toContain('4 gold spent');
	});

	it('says when no gold has moved yet', () => {
		expect(shownPanels(screen(READY, null, en, ON_MOVEMENTS))).toContain('No gold has moved yet.');
	});
});

describe('ShopConfirm (M10 S1)', () => {
	const view = purchaseConfirmView({ name: 'Coffee out', price: 20 }, 124.62, en);

	it('names the reward, its price and the gold left after it, with Cancel first and Buy after it', () => {
		const html = renderToStaticMarkup(<ShopConfirm view={view} answer={noop} />);

		expect(html).toContain('Buy Coffee out?');
		expect(html).toMatch(/Price<\/dt><dd[^>]*>20 gold<\/dd>/);
		expect(html).toMatch(/Gold left after<\/dt><dd[^>]*>104 gold<\/dd>/);
		expect(buttons(html).map(({ text }) => text)).toEqual(['Cancel', 'Buy']);
	});

	it('gives the focus to Cancel, so a second Enter on the Shop never confirms; Buy is one Tab away (L8)', () => {
		const [cancel, buy] = elementsOf(ShopConfirm({ view, answer: noop })).filter((element) => element.type === 'button');
		const refOf = (element: unknown) => (element as { ref?: unknown }).ref ?? null;

		expect(refOf(cancel)).toBe(focusOnDraw);
		expect(refOf(buy)).toBeNull();
	});

	it('answers yes from Buy and no from Cancel', () => {
		const answers: boolean[] = [];
		const [cancel, buy] = elementsOf(ShopConfirm({ view, answer: (yes) => answers.push(yes) })).filter((element) => element.type === 'button');

		(buy?.props.onClick as () => void)();
		(cancel?.props.onClick as () => void)();

		expect(answers).toEqual([true, false]);
	});
});

describe('ShopScreen: paintings from the vault (shop-art S1-S4)', () => {
	const shopArt = (painting: ScenePainting) => sceneArtView({ ...NO_SCENE_ART, shop: painting }).shop;
	const stall = (painting: ShopScreenProps['painting']) => renderToStaticMarkup(<ShopScreen view={stallView(READY, null, NO_CHOICE, en)} onBuy={noop} onTab={noop} onChoose={noop} onAdd={noop} onDelete={noop} painting={painting} />);
	const painted = stall(shopArt({ light: 'app://v/shop-light.webp', dark: 'app://v/shop-dark.webp', lightVideo: null, darkVideo: 'app://v/shop-dark.webm' }));
	const layers = (html: string): string[] => [...html.slice(html.indexOf('data-scene="shop"')).matchAll(/data-layer="(\w+)"/g)].slice(0, 3).map((match) => match[1] ?? '');

	it('marks the stall with its themes and passes the paintings to the stylesheet (S1)', () => {
		expect(painted).toContain(
			'<div class="dromos-library-scene is-shop dromos-stall has-art-light has-art-dark" data-scene="shop" data-period="day" style="--dromos-art-light:url(&quot;app://v/shop-light.webp&quot;);--dromos-art-dark:url(&quot;app://v/shop-dark.webp&quot;)">',
		);
	});

	it('keeps the drawing in its layer for a theme without a painting, and plays a video over its painting (S1, S2)', () => {
		expect(layers(painted)).toEqual(['background', 'drawing', 'panels']);
		expect(painted).toMatch(/<div class="dromos-scene-layer is-background" data-layer="background" aria-hidden="true"><video class="dromos-scene-video is-dark" src="app:\/\/v\/shop-dark\.webm" poster="app:\/\/v\/shop-dark\.webp"/);
		expect(painted).toContain('<svg class="dromos-stall-art');
	});

	it('keeps the gold on its parchment plaque, over the painting (S3)', () => {
		expect(painted).toMatch(/<div class="dromos-scene-layer is-panels" data-layer="panels"><p class="dromos-stall-plaque"><span class="dromos-visually-hidden">Your gold: 124 gold<\/span>/);
	});

	it('leaves the stall as it was without paintings (S4)', () => {
		const plain = screen(READY);
		expect(plain).not.toContain('has-art');
		expect(plain).not.toContain('<video');
		expect(stall(null)).toBe(plain);
		expect(stall(sceneArtView(NO_SCENE_ART).shop)).toBe(plain);
	});
});

describe('HomeScreen: the Shop screen (M10 S4)', () => {
	it('opens the shop behind its plank, burnt in, with nothing of the other screens', () => {
		const html = renderToStaticMarkup(<HomeScreen deps={homeDeps()} initialScreen="shop" />);

		expect(html).toMatch(/<button type="button" class="dromos-plank is-current" aria-current="page">Shop<\/button>/);
		expect(html).toMatch(/<h2[^>]*>Shop<\/h2>/);
		expect(html).toContain('Reading your gold and rewards…');
		// Whole class names: the stall's own layers are `dromos-library-scene` (shop-art S1), which is not the Library.
		for (const section of ['dromos-quests', 'dromos-campaigns', 'dromos-skills', 'dromos-chronicle', 'dromos-library']) expect(html).not.toMatch(new RegExp(`[" ]${section}[" ]`));
	});

	it('lays the Shop paintings found in the vault on the stall (shop-art S1)', () => {
		const deps = homeDeps();
		const painted = { ...NO_SCENE_ART, shop: { light: null, dark: 'app://v/shop-dark.webp', lightVideo: null, darkVideo: null } };
		const html = renderToStaticMarkup(<HomeScreen deps={{ ...deps, shop: { ...deps.shop, sceneArt: { execute: () => painted } } }} initialScreen="shop" />);

		expect(html).toContain('<div class="dromos-library-scene is-shop dromos-stall has-art-dark" data-scene="shop" data-period="');
		expect(html).toContain('style="--dromos-art-dark:url(&quot;app://v/shop-dark.webp&quot;)"');
	});

	it('keeps the shop off the other screens', () => {
		for (const screen of ['home', 'campaigns', 'skills', 'library', 'chronicle'] as const) expect(renderToStaticMarkup(<HomeScreen deps={homeDeps()} initialScreen={screen} />)).not.toContain('dromos-shop');
	});
});

describe('ShopScreen: adding and deleting rewards (H3 S17)', () => {
	it('puts a new reward after the tiles, and Delete under Buy, named by its reward', () => {
		const html = shownPanels(screen(READY));

		expect(html).toMatch(/A new book.*<li><button type="button" class="dromos-ware-new" data-reward-add="true">New reward<\/button><\/li><\/ul>/);
		expect(html).toMatch(/>Buy<\/button><button type="button" class="dromos-btn is-small dromos-ware-delete" data-reward-delete="reward:r-coffee" aria-label="Delete Coffee out">Delete<\/button>/);
	});

	it('puts it under the sentence that says there are none', () => {
		expect(shownPanels(screen({ ...READY, rewards: [] }))).toMatch(/You have no rewards yet\.<\/p><button type="button" class="dromos-ware-new" data-reward-add="true">New reward<\/button>/);
	});

	it('hands back the clicks, and none while something is under way', () => {
		const calls: string[] = [];
		const handlers = { onAdd: () => calls.push('add'), onDelete: (key: string) => calls.push(`delete ${key}`), onBuy: () => calls.push('buy') };
		const click = (tree: ReturnType<typeof treeOf>, name: string) => (tree.find((element) => element.props[name] !== undefined)?.props.onClick as (() => void) | undefined)?.();
		const tree = treeOf(READY, handlers);
		click(tree, 'data-reward-add');
		click(tree, 'data-reward-delete');
		const busy = elementsOf(ShopScreen({ view: stallView(READY, 'reward:r-coffee', NO_CHOICE, en), onTab: noop, onChoose: noop, ...handlers }));
		click(busy, 'data-reward-delete');

		expect(calls).toEqual(['add', 'delete reward:r-coffee']);
	});
});
