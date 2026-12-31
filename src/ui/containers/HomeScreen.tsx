import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { BriefingState, CharacterState, ChooseTitle, EditTask, GameEvent, GameSnapshot, HomeSnapshot, LoadAvatar, LoadHome, LoadSceneArt, LoadTitles, LoadWeekReport, PlayTask, QuestSnapshot, RequestBriefing, StageStanding, SyncGame, SyncQuests, TitlesReading } from '../../application';
import { addDays, type WeekReport } from '../../domain';
import type { Language, Translator } from '../../i18n';
import type { Clock, DeviceStore, PaintingReporter, RefusedWrite, TaskPlay, WorkReporter } from '../../ports';
import type { IconRender } from '../atoms/Icon';
import { LevelRibbon } from '../atoms/LevelRibbon';
import type { MarkdownRender } from '../atoms/MarkdownBlock';
import { SyncButton } from '../atoms/SyncButton';
import { I18nProvider } from '../i18n';
import { OfflineBand } from '../molecules/OfflineBand';
import { PlaqueSkills } from '../molecules/PlaqueSkills';
import type { DromosScreen } from '../molecules/Signpost';
import { StatusBanner } from '../molecules/StatusBanner';
import { BriefingPanel } from '../organisms/BriefingPanel';
import { CharacterPanel, type CharacterPanelState } from '../organisms/CharacterPanel';
import { Chronicle } from '../organisms/Chronicle';
import { ChronicleScreen } from '../organisms/ChronicleScreen';
import { LevelUpPanel } from '../organisms/LevelUpPanel';
import { QuestList } from '../organisms/QuestList';
import { Scene } from '../organisms/Scene';
import { ScreenHeader } from '../organisms/ScreenHeader';
import { SkillsScreen } from '../organisms/SkillsScreen';
import { StageCard } from '../organisms/StageCard';
import { TitlesCard } from '../organisms/TitlesCard';
import { WeekReportCard } from '../organisms/WeekReportCard';
import { briefingRequestMessage, briefingView } from '../presenters/briefingView';
import { characterCardView } from '../presenters/characterCardView';
import { chronicleView } from '../presenters/chronicleView';
import { dayPeriod } from '../presenters/dayPeriod';
import { landscapeArtView } from '../presenters/landscapeArtView';
import { portraitPaintingView } from '../presenters/sceneArtView';
import { bustArtView, PAINTED_OBJECT_IDS, walkerArtView } from '../presenters/walkerArtView';
import { historyView } from '../presenters/historyView';
import { ceremonyView, gameNotices } from '../presenters/levelUpView';
import { FIRST_AVATAR, type AvatarView } from '../presenters/avatar';
import { avatarView } from '../presenters/avatarView';
import { plaqueSkillsView } from '../presenters/plaqueSkillsView';
import { playMessage, refusedMessage, type PlayMessage } from '../presenters/playMessage';
import { questListView, questPanelView, type QuestFilter } from '../presenters/questListView';
import { toggled } from '../presenters/toggled';
import { heldProgress, visitCardView, type VisitDelta } from '../presenters/sinceVisitView';
import { skillsPageView, skillsScreenView } from '../presenters/skillsView';
import { stageCardView, type StageCardView } from '../presenters/stageCardView';
import { agoText, minutesSince, syncBannerView } from '../presenters/syncBanner';
import { titleArrival, titlesCardView, withTitleArrival, type TitlesCardView } from '../presenters/titlesCardView';
import { walkerView } from '../presenters/walkerView';
import { weekReportView } from '../presenters/weekReportView';
import { letterTextShown, openLetter, storedLetterMark } from './briefingLetter';
import { scheduleLetterText, windowScheduler } from './letterText';
import { storedOpenCampaigns, toggleCampaign } from './campaignFold';
import { CampaignsPanel, type CampaignsDeps } from './CampaignsPanel';
import { startClockTick } from './clockTick';
import { readAfterSync } from './homeRefresh';
import { noteSeen, settleVisit, storedLastSeen } from './lastVisit';
import { LibraryPanel, type CardModal, type LibraryDeps } from './LibraryPanel';
import { ReadingDeskPanel } from './ReadingDeskPanel';
import { ShopPanel, type ShopDeps } from './ShopPanel';
import { newKindOf, playOf, skillChoices, tickOf } from './questActions';
import { QuestCardForm } from './QuestCardForm';
import type { OpenCard } from './shopActions';
import { markTitlesSeen, newTitleNotice } from './titlesNotice';
import { storedWeekOpen, toggleWeek } from './weekFold';
import { useCeremonyPhase } from './useCeremonyPhase';

/** What the home screen needs from the application layer; built in `src/composition`. */
export interface HomeScreenDeps {
	readonly loadHome: Pick<LoadHome, 'execute'>;
	readonly syncQuests: Pick<SyncQuests, 'execute'>;
	/** Completes, ticks and takes back from the quest list (H3 S12). Never rejects. */
	readonly playTask: Pick<PlayTask, 'execute' | 'isBusy' | 'isAhead'>;
	/** What the card of a quest reads and writes (H3 S12). Never rejects. */
	readonly editTask: Pick<EditTask, 'find' | 'create' | 'save' | 'remove'>;
	/** What the server refused of what waited on this device, to be told once (H3 S13). */
	readonly takeRefused: () => readonly RefusedWrite[];
	/** Calls `then` each time the device is online again. Returns the unsubscribe function. */
	readonly whenOnline: (then: () => void) => () => void;
	/** A new random id, for a quest that is about to be written. */
	readonly newId: () => string;
	/** The game sync: the progress, the unlocks and what is new. Never rejects. */
	readonly syncGame: Pick<SyncGame, 'execute'>;
	/** The session's game state right now; reads `syncing` as soon as `syncGame.execute()` returns. */
	readonly gameSnapshot: () => GameSnapshot;
	/**
	 * The figure's stage and earned skills (M11 S1) and the stage card's road (stage-card S1), from one
	 * read of the notes and the last game known, never from the server. Never rejects.
	 */
	readonly loadAvatar: Pick<LoadAvatar, 'read'>;
	/** Opens the stage card over the workspace (stage-card S1), in the library book card's modal; the titles card too (titles S5). */
	readonly openCard: OpenCard;
	/** The titles Esdras granted (titles S5), read from `Titles.md` on open and after every sync, never from the server. Never rejects. */
	readonly loadTitles: Pick<LoadTitles, 'execute'>;
	/** Tells the server a granted title (ADR-020). Never rejects. */
	readonly chooseTitle: Pick<ChooseTitle, 'execute'>;
	/**
	 * The card "Your week" (app-reports S1-S3): the notes Kairos and Cheshbon wrote, read from the vault on open
	 * and after every sync, as the titles are, never from the server and never written. Never rejects.
	 */
	readonly loadWeekReport: Pick<LoadWeekReport, 'execute'>;
	/** The level-up ceremony was closed. */
	readonly dismissGameEvents: () => void;
	/** The game events not toasted yet; each one comes out once. */
	readonly takeGameAnnouncements: () => readonly GameEvent[];
	/** Shows a brief toast. */
	readonly notify: (message: string) => void;
	/** Renders the text of the briefing as a note. */
	readonly renderMarkdown: MarkdownRender;
	/** The user's paintings from the vault, Esdras's portrait among them (letter-art S2), read on open and on every sync. Never throws. */
	readonly sceneArt: Pick<LoadSceneArt, 'execute'>;
	/** The user's painting of the walker and of the skills' objects (landscape-art S9), read with the paintings: on open and on every sync. Never throws. */
	readonly walkerArt: Pick<LoadSceneArt, 'walker'>;
	/** Draws a line icon of the host app. */
	readonly renderIcon: IconRender;
	/** Copies the command of the job; `null` where it cannot be run, and the button does not show. */
	readonly requestBriefing: Pick<RequestBriefing, 'execute'> | null;
	/** Opens the plugin's own settings tab; `null` where it cannot be opened, and the signpost has no settings plank. */
	readonly openSettings: (() => void) | null;
	/** The session's quests right now; reads `syncing` as soon as `syncQuests.execute()` returns. */
	readonly questSnapshot: () => QuestSnapshot;
	readonly clock: Clock;
	/** This device's own small state: the mark of the last letter of Esdras opened here (game-ui S13), and what it last saw of the game (S15). */
	readonly deviceStore: DeviceStore;
	/** Told which painting each scene shows, for the performance report (perf S8); without one, scenes report nothing. */
	readonly paintingReporter?: PaintingReporter;
	/** Told how long the home's first render and each Markdown render took, for the performance report (perf S11); without one, nothing is measured. */
	readonly workReporter?: WorkReporter;
	readonly campaigns: CampaignsDeps;
	/** The library screen (M7 S5): the books, the card and its actions. */
	readonly library: LibraryDeps;
	/** The Shop screen (M10 S4): the gold, the rewards and buying them. */
	readonly shop: ShopDeps;
	/** The translator for the language chosen in the settings; read on every render. */
	readonly translator: () => Translator;
	/** The interface language, for the `lang` of the screen; read on every render. */
	readonly language: () => Language;
	/** Calls `onChange` whenever the settings change, so the open view re-renders (a language switch applies at once). Returns the unsubscribe function. */
	readonly subscribeSettings: (onChange: () => void) => () => void;
}

type CharacterShown = CharacterState | { readonly kind: 'loading' };

/**
 * Since the last visit on this device (game-ui S15): `waiting` until the open sync settles, then
 * what changed, `null` on a first visit or when nothing did. It stays so until the next open.
 */
type Visit = { readonly kind: 'waiting' } | { readonly kind: 'settled'; readonly delta: VisitDelta | null };

/**
 * Where the view is: the screen on show, and the campaign the campaigns screen shows, which a
 * home card or a tab chose (game-ui S7, S8); `null` shows the first one.
 */
interface Place {
	readonly screen: DromosScreen;
	readonly campaign: string | null;
}

/** Numbers the open views, so each one's letter has its own ids in the window (aria-controls). */
let viewCount = 0;
/** Numbers the week cards of the open views, so each one's body has its own id (aria-controls). */
let reportCount = 0;

/**
 * The only UI component that calls `application/` (S8). On mount and on
 * "Sincronizar" it reads the character (LoadHome, no network), renders it with
 * the session's quests, then runs one SyncQuests: it renders the `syncing`
 * snapshot first and the outcome when the sync settles. What this device remembers of the game shows
 * until the server answers (H3 S5). The game sync runs next to it and, when it finishes, the character
 * is read again if the game has moved. Each run
 * also bumps `syncKey`, which makes the campaigns panel sync too. No polling (S7).
 *
 * It holds the screens of the view (game-ui S1): home, campaigns, skills, the library (M7 S5), the
 * Chronicle (M9 S3) and the Shop (M10 S4), under one scene with a signpost and the character's plaque (home-header S2), which
 * shows on every screen with the skills nearest to unlocking (S3). Changing screen, campaign tab
 * or skill spends no
 * request: they are only state here, and the campaigns panel stays mounted in its slot on every
 * screen. The library reads the vault each time its screen opens; the habits beside its desk follow
 * the campaigns' sync through `syncKey`.
 * A character level in the game events runs the level-up ceremony (game-ui S4): its timing lives
 * here, and the plaque, the ribbon and the panel are drawn from the step it is at.
 *
 * Since the last visit (game-ui S15): the record this device kept is read once on open. While the
 * open sync runs, the bar and the walker wait where that record left them; once it settles and
 * the character is read again, they move to the new values and a line under the bar says what
 * changed, which a live region announces once. The new record is written then, and after every
 * later sync while the view stays open.
 *
 * The world reacts (game-ui S17): the scene's sky follows the hour of the clock, read on every
 * render, so the periodic re-render turns it with no timer of its own, and a campfire burns once
 * every daily is done. On home, the chronicle lists the last deeds of the ledger (S18); its "View
 * history" opens the Chronicle screen (M9 S3) on the current week, which "← Path" leaves for home.
 *
 * The plaque's portrait opens the stage card (stage-card S1) once the vault is read: a modal drawn
 * from the same read as the figure, drawn again while open when a later read changes it, and closed
 * when the view closes. It reads nothing of its own.
 *
 * The titles (titles S5, ADR-020): `Titles.md` is read on open and after every sync, as the figure is.
 * With a readable title, the plaque's title opens the titles card, where choosing one tells the
 * server, reads the character again and closes the card, the focus back on the title; one that is not
 * saved keeps the card open with its line. A title granted after the last one this device saw
 * shows a notice line once; one that arrives while the view is open is also said by the sync line's
 * live region. Opening the card marks the titles seen.
 *
 * Home (home-header S1) holds Esdras's letter and today's quests in its first column, the
 * campaigns, the small reading desk (the books being read, the library's cards), the week card and
 * the chronicle in its second; narrow panes stack them in that order, under the level-up panel when
 * there is one.
 *
 * The week card (app-reports S7): the notes Kairos and Cheshbon left for the last complete week, read
 * on open and after every sync, as the titles are. It is folded until opened and this device keeps
 * the fold, as the campaign cards (home-fit S1); while neither app has written, it is not drawn.
 */
export function HomeScreen({ deps, initialScreen = 'home' }: { readonly deps: HomeScreenDeps; readonly initialScreen?: DromosScreen }) {
	const [character, setCharacter] = useState<CharacterShown>({ kind: 'loading' });
	// `null` until the first read: saying Esdras has not written would be a guess.
	const [briefing, setBriefing] = useState<BriefingState | null>(null);
	const [quests, setQuests] = useState<QuestSnapshot>(deps.questSnapshot);
	const [game, setGame] = useState<GameSnapshot>(deps.gameSnapshot);
	const [syncKey, setSyncKey] = useState(0);
	const [selectedSkill, setSelectedSkill] = useState<string | null>(null);
	// The week the Chronicle screen shows; `null` is the current one, which every opening shows first (M9 S2).
	const [selectedWeek, setSelectedWeek] = useState<string | null>(null);
	const [place, setPlace] = useState<Place>({ screen: initialScreen, campaign: null });
	// The letter folds on every open of the view and stays as it was while the screen changes (S13).
	const [letterOpen, setLetterOpen] = useState(false);
	// The letter's text is drawn at its first unroll, or once the view has been open a while and is idle, whichever comes first (perf S10).
	const [letterText, setLetterText] = useState(false);
	// The paintings, Esdras's portrait and the landscape among them (letter-art S2, landscape-art S1): read when the view opens and again on every sync.
	const [art, setArt] = useState(() => deps.sceneArt.execute());
	// The painted walker, read with them (landscape-art S9).
	const [walkerArt, setWalkerArt] = useState(() => deps.walkerArt.walker(PAINTED_OBJECT_IDS));
	// Today's quests fold to 4 rows on every open of the view (missions S3, home-fit S3).
	const [questsExpanded, setQuestsExpanded] = useState(false);
	// The chronicle folds to its three newest deeds on every open of the view (home-fit S2).
	const [chronicleExpanded, setChronicleExpanded] = useState(false);
	const [openMissions, setOpenMissions] = useState<ReadonlySet<string>>(() => new Set());
	const [questFilter, setQuestFilter] = useState<QuestFilter>('all');
	// What came of the last quest touched (H3 S12).
	// The habit whose score is on its way.
	const [scoring, setScoring] = useState<string | null>(null);
	const [questLine, setQuestLine] = useState<PlayMessage | null>(null);
	// The card of a quest while it is open.
	const questCard = useRef<CardModal | null>(null);
	const [touchedQuest, setTouchedQuest] = useState<string>();
	const [readMark, setReadMark] = useState<unknown>(() => storedLetterMark(deps.deviceStore));
	// The campaign cards of home fold to one row; the ones left open are remembered on this device (home-fit S1).
	const [openCampaigns, setOpenCampaigns] = useState<ReadonlySet<string>>(() => storedOpenCampaigns(deps.deviceStore));
	const [letterId] = useState(() => `dromos-letter-${(viewCount += 1)}`);
	const [chronicleId] = useState(() => `dromos-chronicle-${(viewCount += 1)}`);
	const [lastSeen] = useState(() => storedLastSeen(deps.deviceStore));
	const [visit, setVisit] = useState<Visit>({ kind: 'waiting' });
	// The figure on the plaque and the road (M11 S1): the young runner until the vault is read.
	const [avatar, setAvatar] = useState<AvatarView>(FIRST_AVATAR);
	// The stage card's road (stage-card S1), from the read that drew the figure; `null` until the vault is read.
	const [stages, setStages] = useState<StageStanding | null>(null);
	const stagesCard = useRef<CardModal | null>(null);
	// The titles (titles S5): `null` until `Titles.md` is read; the notice of a new one; what the live region adds.
	const [titles, setTitles] = useState<TitlesReading | null>(null);
	const [titleNews, setTitleNews] = useState<string | null>(null);
	const [arrival, setArrival] = useState<string | null>(null);
	const [titleFailed, setTitleFailed] = useState(false);
	// Bumped when a chosen title is written and read again: the card closes once that render is drawn.
	const [titleChosen, setTitleChosen] = useState(0);
	const titlesCard = useRef<CardModal | null>(null);
	// The week card (app-reports S7): `null` until the vault is read; folded until opened, the fold kept on this device.
	const [week, setWeek] = useState<WeekReport | null>(null);
	const [weekOpen, setWeekOpen] = useState(() => storedWeekOpen(deps.deviceStore));
	const [weekId] = useState(() => `dromos-report-${(reportCount += 1)}`);
	const choosing = useRef(false);
	const visitSettled = useRef(false);
	const { screen } = place;
	const mounted = useRef(false);
	const frame = useRef<HTMLDivElement>(null);
	const main = useRef<HTMLElement>(null);
	useScreenFocus(screen, frame, main);
	useClockTick(frame);
	useSettingsChange(deps.subscribeSettings);
	const t = deps.translator();
	// Presenters run again only when their inputs change, not on every render of the clock's tick (perf S5).
	const skills = useMemo(() => skillsPageView(game, t), [game, t]);
	const ceremony = useMemo(() => ceremonyView(game.events, [...skills.earned, ...skills.locked], t), [game.events, skills, t]);
	const phase = useCeremonyPhase(ceremony?.level ?? null);
	const go = useCallback((next: DromosScreen): void => setPlace((current) => ({ ...current, screen: next })), []);
	const openHistory = useCallback((): void => {
		setSelectedWeek(null);
		go('chronicle');
	}, [go]);
	const goHome = useCallback((): void => go('home'), [go]);
	const selectCampaign = useCallback((path: string): void => setPlace((current) => ({ ...current, campaign: path })), []);
	const toggleCampaignCard = (path: string): void => setOpenCampaigns(toggleCampaign(deps.deviceStore, openCampaigns, path));
	const toggleWeekCard = (): void => setWeekOpen(toggleWeek(deps.deviceStore, weekOpen));
	// Closing the panel takes its button away: the focus goes back to the character's name, on the plaque.
	const dismissEvents = useCallback((): void => {
		deps.dismissGameEvents();
		setGame(deps.gameSnapshot());
		frame.current?.querySelector<HTMLElement>('[data-screen-heading]')?.focus({ preventScroll: true });
	}, [deps]);
	// A medallion of the plaque opens the Skills screen on its skill (S3), as the home row did.
	const openSkill = useCallback(
		(skillId: string): void => {
			setSelectedSkill(skillId);
			go('skills');
		},
		[go],
	);
	const { requestBriefing } = deps;
	const onRequestBriefing = requestBriefing
		? (): void => {
				void requestBriefing.execute().then((request) => deps.notify(briefingRequestMessage(request, deps.translator())));
			}
		: null;
	// Opening the letter marks it read on this device, which takes the wax seal off.
	const toggleLetter = (): void => {
		if (!letterOpen) {
			const mark = openLetter(briefing, deps.deviceStore);
			if (mark) setReadMark(mark);
		}
		setLetterText((shown) => letterTextShown(shown, !letterOpen));
		setLetterOpen(!letterOpen);
	};
	// The fold button at the letter's end: the focus goes back to the top toggle and the panel's head
	// comes into view, as the letter rolls up under it.
	const foldLetter = (): void => {
		setLetterOpen(false);
		const toggle = main.current?.querySelector<HTMLElement>(`#${letterId}-toggle`);
		toggle?.focus({ preventScroll: true });
		toggle?.closest('.dromos-briefing')?.querySelector('.dromos-briefing-head')?.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
	};
	const announce = useCallback((): void => {
		gameNotices(deps.takeGameAnnouncements(), deps.translator()).forEach((message) => deps.notify(message));
	}, [deps]);

	// A read after a sync that fails keeps what is on screen: that note was readable a moment ago.
	const showLaterRead = useCallback((home: HomeSnapshot): void => {
		if (home.character.kind !== 'unreadable') setCharacter(home.character);
		if (home.briefing.kind !== 'unreadable') setBriefing(home.briefing);
	}, []);

	// The first settled sync of this open tells what changed since the record; every one keeps the new record.
	const seeVisit = useCallback((): void => {
		const snapshot = deps.gameSnapshot();
		if (visitSettled.current) {
			noteSeen(deps.deviceStore, snapshot, deps.clock);
			return;
		}
		visitSettled.current = true;
		setVisit({ kind: 'settled', delta: settleVisit(deps.deviceStore, lastSeen, snapshot, deps.clock) });
	}, [deps, lastSeen]);

	// Read on open and after a sync that moved the game, never per render: it scans the vault's notes.
	const readAvatar = useCallback(async (): Promise<void> => {
		const reading = await deps.loadAvatar.read();
		if (!mounted.current) return;
		setAvatar(avatarView(reading.avatar));
		setStages(reading.stages);
	}, [deps]);

	// Read on open and after every sync, as the figure is: a vault read only. A title granted after the last
	// one seen here shows its notice at once; the sentence the live region says is handed back, so the
	// caller adds it when the sync line has settled and the title is said once (verifier B1).
	const readTitles = useCallback(async (): Promise<string | null> => {
		const reading = await deps.loadTitles.execute();
		if (!mounted.current) return null;
		setTitles(reading);
		const news = newTitleNotice(deps.deviceStore, reading.titles);
		if (news === null) return null;
		setTitleNews(news.title);
		return titleArrival(news.title, deps.translator());
	}, [deps]);

	// Read on open and after every sync, as the titles are: the notes of Kairos and Cheshbon, a vault read only.
	const readWeek = useCallback(async (): Promise<void> => {
		const report = await deps.loadWeekReport.execute();
		if (mounted.current) setWeek(report);
	}, [deps]);

	const refresh = useCallback(async (): Promise<void> => {
		const home = await deps.loadHome.execute();
		if (!mounted.current) return;
		setCharacter(home.character);
		setBriefing(home.briefing);
		setArt(deps.sceneArt.execute());
		setWalkerArt(deps.walkerArt.walker(PAINTED_OBJECT_IDS));
		setArrival(null);
		// The figure, the week and the titles are read here and not again: the sync does not change the week or the titles.
		void readAvatar();
		void readWeek();
		const titlesRead = readTitles();
		// Starting the sync first means this render already shows `syncing` next to the session's last quests.
		setSyncKey((key) => key + 1);
		const waited = deps.questSnapshot().waiting > 0;
		const pending = deps.syncQuests.execute();
		const gamePending = deps.syncGame.execute(() => {
			if (mounted.current) setGame(deps.gameSnapshot());
		});
		setQuests(deps.questSnapshot());
		setGame(deps.gameSnapshot());
		const synced = await pending;
		// A title found on open joins the settled sync line in the same render, never the "syncing" one.
		const opening = await titlesRead;
		if (mounted.current) {
			setQuests(synced);
			if (opening !== null) setArrival(opening);
			const refused = refusedMessage(deps.takeRefused(), deps.translator());
			// Once everything is out, a line that says "not sent yet" is not true any more.
			if (refused || (waited && synced.waiting === 0)) setQuestLine(refused);
		}
		await gamePending;
		// The state as it is now: a closed banner may have changed it since the sync ended.
		if (mounted.current) {
			setGame(deps.gameSnapshot());
			announce();
		}
		// The character and the figure are read again only if the game has moved since they were read (perf S4).
		await readAfterSync({
			moved: deps.gameSnapshot().version !== home.version,
			readHome: async () => {
				const updated = await deps.loadHome.execute();
				if (mounted.current) showLaterRead(updated);
			},
			// After the character is read again, so the bar and the walker set off once, to the new values.
			seeVisit: () => {
				if (mounted.current) seeVisit();
			},
			// The sync may have earned a skill or a level: the figure may have grown.
			readAvatar: () => void readAvatar(),
		});
	}, [deps, announce, showLaterRead, seeVisit, readAvatar, readTitles, readWeek]);

	// The quests show it at once. The rest of the game is read when the last of them has its answer.
	const play = useCallback(
		async (what: TaskPlay): Promise<void> => {
			const pending = deps.playTask.execute(what);
			setTouchedQuest(what.taskId);
			setQuests(deps.questSnapshot());
			const outcome = await pending;
			const message = playMessage(outcome, deps.translator());
			if (!mounted.current) {
				if (outcome.kind === 'refused' && message) deps.notify(message.text);
				return;
			}
			setQuests(deps.questSnapshot());
			setQuestLine(message);
			setScoring((current) => (current === what.taskId ? null : current));
			if (deps.playTask.isBusy()) return;
			// While it waits for a reason the banner says already, there is nothing new to read.
			if (outcome.kind === 'waiting' && !deps.playTask.isAhead() && deps.questSnapshot().status.kind === outcome.status.kind) return;
			await refresh();
			// A sync that was already on its way may have brought the game of before.
			if (mounted.current && outcome.kind !== 'waiting' && !deps.playTask.isBusy() && deps.playTask.isAhead()) await refresh();
		},
		[deps, refresh],
	);

	// What was done without a connection goes out as soon as there is one.
	useEffect(
		() =>
			deps.whenOnline(() => {
				if (deps.questSnapshot().waiting > 0) void refresh();
			}),
		[deps, refresh],
	);

	// Once the view has been open a while and the window is idle, the letter's text is drawn ahead of the first unroll; leaving cancels what is pending.
	useEffect(() => {
		if (letterText) return undefined;
		return scheduleLetterText(windowScheduler(frame.current?.ownerDocument.defaultView ?? window), () => setLetterText(true));
	}, [letterText]);

	useEffect(() => {
		mounted.current = true;
		void refresh();
		return () => {
			mounted.current = false;
			// Closing the view closes the stage card and the titles card left open over the workspace.
			stagesCard.current?.close();
			titlesCard.current?.close();
			questCard.current?.close();
		};
	}, [refresh]);

	const home = screen === 'home';
	const offline = quests.status.kind === 'offline';
	// The day is an input of these views: they are drawn again when it turns, not before.
	const today = deps.clock.today();
	const questPanel = useMemo(
		() =>
			questPanelView(questListView(quests.quests, today, t, game.questPrices), t, {
				expanded: questsExpanded,
				openMissions,
				filter: questFilter,
				touched: touchedQuest,
				habits: quests.habits,
				waiting: quests.waiting,
				scoring,
				yesterday: questListView(quests.yesterday, addDays(today, -1), t, game.questPrices),
			}),
		[quests.quests, quests.yesterday, today, t, game.questPrices, questsExpanded, openMissions, questFilter, touchedQuest],
	);
	const score = async (habitId: string, direction: 'up' | 'down'): Promise<void> => {
		setScoring(habitId);
		await play({ kind: direction, taskId: habitId, day: today });
	};
	// `null` opens the card of a new quest. The focus goes back to what opened it, which a quest just deleted takes with it.
	const openQuest = (questId: string | null): void => {
		const task = questId === null ? null : deps.editTask.find(questId);
		if (questCard.current || (questId !== null && task === null)) return;
		const opener = frame.current?.ownerDocument.activeElement;
		const say = (text: string): void => {
			if (mounted.current) setQuestLine({ text, undo: null });
			else deps.notify(text);
		};
		questCard.current = deps.openCard({
			label: t(task ? 'questCard.edit' : 'questCard.new'),
			lang: language,
			className: 'dromos-confirm-modal',
			content: (
				<I18nProvider t={t}>
					<QuestCardForm
						editTask={deps.editTask}
						quest={task ? { task } : { newId: deps.newId(), kind: newKindOf(questFilter) }}
						skills={skillChoices(game.skills, task && task.kind !== 'habit' ? task.skills : [])}
						today={today}
						onDone={(text) => {
							say(text);
							questCard.current?.close();
							if (mounted.current) void refresh();
						}}
						onUnsaved={say}
					/>
				</I18nProvider>
			),
			onClose: () => {
				questCard.current = null;
				if (opener?.instanceOf(HTMLElement) && opener.isConnected) opener.focus({ preventScroll: true });
			},
		});
	};
	const chronicle = useMemo(() => (home ? chronicleView(game.deeds, today, t, { expanded: chronicleExpanded }) : null), [home, game.deeds, today, t, chronicleExpanded]);
	const weekCard = useMemo(() => (home ? weekReportView(week, today, t) : null), [home, week, today, t]);
	// The time of day the scene shows, and with it the landscape's painting (landscape-art S4).
	const period = dayPeriod(deps.clock.now());
	// The scene and the portraits are memoized components: the paintings handed to them keep their identity until what they come from changes (perf S5).
	const landscapePainting = useMemo(() => landscapeArtView(art.landscape, period), [art.landscape, period]);
	const walkerPainting = useMemo(() => walkerArtView(walkerArt, avatar), [walkerArt, avatar]);
	const bustPainting = useMemo(() => bustArtView(walkerArt, avatar), [walkerArt, avatar]);
	const esdrasPortrait = useMemo(() => portraitPaintingView(art.esdras), [art.esdras]);
	const banner = withTitleArrival(syncBannerView(quests, deps.clock.now(), t), arrival);
	const language = deps.language();
	// A character level opens the panel once the ribbon unfurls; skill events alone open it at once.
	const showCeremony = home && ceremony !== null && (ceremony.level === null || phase === 'final');
	const characterCeremony = ceremony?.level != null ? { level: ceremony.level, phase } : null;
	const ribbon = useMemo(() => (showCeremony && ceremony.ribbon ? <LevelRibbon kicker={ceremony.ribbon.kicker} title={ceremony.ribbon.title} /> : null), [showCeremony, ceremony]);
	const standing = character.kind === 'found' ? character.character : null;
	const motion = canAnimate();
	// While the open sync runs the bar and the walker wait at the record's place, if they may move later.
	const held = visit.kind === 'waiting' && motion && standing ? heldProgress(lastSeen, standing) : null;
	const cardVisit = visitCardView({ delta: visit.kind === 'settled' ? visit.delta : null, held, ceremony: characterCeremony?.phase ?? null, motion }, t);
	const walker = walkerView(standing, characterCeremony === null ? (held?.fraction ?? null) : null, characterCeremony);
	const plaqueSkills = useMemo(() => plaqueSkillsView(skills, t), [skills, t]);
	const waiting = game.status.kind === 'syncing';
	const panel = useMemo(() => panelState(character, waiting, t), [character, waiting, t]);
	const owner = panel.kind === 'found' ? panel.view.name : null;
	// Built when the portrait is selected, never per render: the road as the figure's read left it.
	const openStages =
		stages !== null && owner !== null
			? (): void => {
					if (stagesCard.current) return;
					const view = stageCardView(stages, avatar, owner, deps.clock.today(), t, walkerArt);
					stagesCard.current = openStageCard(deps.openCard, view, language, () => frame.current?.querySelector<HTMLElement>('.dromos-portrait-open') ?? null, () => {
						stagesCard.current = null;
					});
				}
			: undefined;
	const currentTitle = standing?.title ?? '';
	// Writes the chosen title; once it is written and read again, the card closes (the effect below), the focus
	// back on the title button, which by then names the new title. A write that fails keeps the card open with its line.
	const chooseTitle = useCallback(
		async (title: string): Promise<void> => {
			if (choosing.current) return;
			choosing.current = true;
			try {
				const outcome = await deps.chooseTitle.execute(title);
				if (!mounted.current) return;
				if (outcome !== 'saved') {
					setTitleFailed(true);
					return;
				}
				const updated = await deps.loadHome.execute();
				if (!mounted.current) return;
				showLaterRead(updated);
				setTitleFailed(false);
				setTitleChosen((count) => count + 1);
			} finally {
				choosing.current = false;
			}
		},
		[deps, showLaterRead],
	);
	const onChooseTitle = useCallback((title: string): void => void chooseTitle(title), [chooseTitle]);
	// Built when the title or the notice is selected, never per render: the titles as the last read left them.
	const openTitles =
		titles !== null && titles.titles.length > 0 && owner !== null
			? (): void => {
					if (titlesCard.current) return;
					const view = titlesCardFor(titles, owner, currentTitle, deps.clock.today(), t, false);
					if (view === null) return;
					markTitlesSeen(deps.deviceStore, titles.titles);
					setTitleNews(null);
					setTitleFailed(false);
					titlesCard.current = openTitlesCard(deps.openCard, view, onChooseTitle, language, () => frame.current?.querySelector<HTMLElement>('.dromos-title-open') ?? null, () => {
						titlesCard.current = null;
					});
				}
			: undefined;
	// While open, the titles card follows a later read, a failed write and the language; with no title or no character left it closes.
	useEffect(() => {
		const card = titlesCard.current;
		if (!card) return;
		const view = titlesCardFor(titles, owner, currentTitle, deps.clock.today(), deps.translator(), titleFailed);
		if (view === null) {
			card.close();
			return;
		}
		card.show(<TitlesCard view={view} onChoose={onChooseTitle} />);
	}, [titles, owner, currentTitle, titleFailed, language, onChooseTitle, deps]);
	// A chosen title was written and the plaque drawn with it: the card closes and the focus goes back to the title.
	useEffect(() => {
		if (titleChosen > 0) titlesCard.current?.close();
	}, [titleChosen]);
	// While open, the card follows a later read and the language; with no character left it closes.
	useEffect(() => {
		const card = stagesCard.current;
		if (!card) return;
		if (stages === null || owner === null) {
			card.close();
			return;
		}
		card.show(<StageCard view={stageCardView(stages, avatar, owner, deps.clock.today(), deps.translator(), walkerArt)} />);
	}, [stages, avatar, owner, language, walkerArt, deps]);
	return (
		<I18nProvider t={t}>
			{/* `lang` on the frame covers the signpost; the one on <main> stays for the content. */}
			<div className="dromos-frame" lang={language} ref={frame}>
				{offline ? <OfflineBand text={offlineBandText(quests, deps.clock.now(), t)} /> : null}
				{/* The scene and, after it, the character's plaque (S2): the stylesheet sets the plaque in the scene's
				    corner on wide panes and under it on narrow ones. Keyboard order: the signpost, the plaque, the screen. */}
				<div className="dromos-header">
					<Scene
						screen={screen}
						offline={offline}
						onGo={go}
						onSettings={deps.openSettings}
						ribbon={ribbon}
						walker={walker.fraction}
						gateLabel={walker.gateLevel === null ? null : t('character.level', { level: walker.gateLevel })}
						period={period}
						campfire={questPanel.dayComplete}
						avatar={avatar}
						painting={landscapePainting}
						walkerPainting={walkerPainting}
					/>
					<CharacterPanel
						state={panel}
						ceremony={characterCeremony?.phase ?? null}
						visit={cardVisit}
						heading={home}
						avatar={avatar}
						painting={bustPainting}
						onOpenStages={openStages}
						onOpenTitles={openTitles}
						titleNews={titleNews}
						skills={plaqueSkills ? <PlaqueSkills view={plaqueSkills} onOpen={openSkill} renderIcon={deps.renderIcon} /> : null}
						footer={
							<div className="dromos-sync-line">
								{/* While offline the band above the scene says it (S10), so the line shows only Sync (game-ui S14);
								    the banner stays mounted and quiet, so its live region only changes text (S12). */}
								<StatusBanner {...banner} quiet={offline} />
								<SyncButton syncing={quests.status.kind === 'syncing'} onSync={() => void refresh()} />
							</div>
						}
					/>
				</div>
				<main className={`dromos-home is-${screen}`} lang={language} ref={main} tabIndex={-1}>
					{/* Every slot keeps its place on every screen, so React keeps the campaigns panel mounted: the two
					    columns of home (S1) are drawn on every screen, the campaigns panel always first in the second.
					    Off home and on narrow panes the stylesheet lets their content flow as the screen's own. */}
					{screen === 'skills' ? <ScreenHeader title={t('screen.skills')} /> : null}
					{showCeremony ? <LevelUpPanel view={ceremony} onDismiss={dismissEvents} renderIcon={deps.renderIcon} /> : null}
					<div className="dromos-home-column is-start">
						{home && briefing ? (
							<BriefingPanel
								view={briefingView(briefing, deps.clock.today(), skills.locked, t, readMark, letterText)}
								renderMarkdown={deps.renderMarkdown}
								onRequest={onRequestBriefing}
								renderIcon={deps.renderIcon}
								open={letterOpen}
								letterId={letterId}
								onToggle={toggleLetter}
								onFold={foldLetter}
								portrait={esdrasPortrait}
							/>
						) : null}
						{home ? (
							<QuestList
								view={questPanel}
								onToggleMore={() => setQuestsExpanded((current) => !current)}
								onToggleSubtasks={(questId) => setOpenMissions((current) => toggled(current, questId))}
								onFilter={setQuestFilter}
								onPlay={(row) => void play(playOf(row, today))}
								onPlayYesterday={(row) => void play(playOf(row, addDays(today, -1)))}
								onTick={(questId, item) => void play(tickOf(questId, item))}
								outcome={questLine}
								onScore={(habitId, direction) => void score(habitId, direction)}
								onOpen={(questId) => openQuest(questId)}
								onCreate={() => openQuest(null)}
								onUndo={(undo) => void play(undo)}
							/>
						) : null}
					</div>
					<div className="dromos-home-column is-end">
						{/* On the campaigns screen the panel draws the header card too: it alone knows the campaign's name. */}
						<CampaignsPanel
							deps={deps.campaigns}
							syncKey={syncKey}
							hidden={screen === 'skills' || screen === 'library' || screen === 'chronicle' || screen === 'shop'}
							home={home ? { open: openCampaigns, onToggle: toggleCampaignCard, onOpen: (path) => setPlace({ screen: 'campaigns', campaign: path }) } : undefined}
							screen={screen === 'campaigns' ? { selected: place.campaign, onSelect: selectCampaign } : undefined}
						/>
						{home ? <ReadingDeskPanel deps={deps.library} language={language} period={period} /> : null}
						{weekCard ? <WeekReportCard view={weekCard} open={weekOpen} bodyId={weekId} onToggle={toggleWeekCard} renderIcon={deps.renderIcon} /> : null}
						{chronicle ? <Chronicle view={chronicle} listId={chronicleId} onToggleMore={() => setChronicleExpanded((current) => !current)} onOpenHistory={openHistory} /> : null}
					</div>
					{screen === 'skills' ? (
						<SkillsScreen page={skills} view={skillsScreenView(skills, selectedSkill, t)} onSelect={setSelectedSkill} renderIcon={deps.renderIcon} />
					) : null}
					{/* The Chronicle draws its own header card, which leads back to the path (M9 S3). */}
					{screen === 'chronicle' ? <ChronicleScreen view={historyView(game.history, selectedWeek, deps.clock.today(), t)} onSelectWeek={setSelectedWeek} onBack={goHome} /> : null}
					{/* The library draws its own header card: on a shelf it names the shelf and leads back. */}
					{screen === 'library' ? (
						<LibraryPanel deps={deps.library} language={language} period={period} syncKey={syncKey} />
					) : null}
					{/* The Shop draws its own header card and its stall, the gold on its plaque (M10 S4, S6); it reads the server on open and on Sync. */}
					{screen === 'shop' ? <ShopPanel deps={deps.shop} language={language} syncKey={syncKey} period={period} /> : null}
				</main>
				{/* Outside the screens, so it is never mounted again: it announces the line of the visit once. */}
				<p className="dromos-visually-hidden dromos-since-news" role="status">
					{cardVisit.line ?? ''}
				</p>
			</div>
		</I18nProvider>
	);
}

/**
 * Opens the stage card over the workspace (stage-card S1), in the library book card's modal at its own
 * width, named after the character. However it closes (Escape, its close button, the view closing),
 * `onClosed` runs and the focus goes back to the portrait that opened it, when that is still drawn.
 */
export function openStageCard(open: OpenCard, view: StageCardView, lang: string, portrait: () => HTMLElement | null, onClosed: () => void): CardModal {
	return open({
		label: view.ariaLabel,
		lang,
		className: 'dromos-stage-modal',
		content: <StageCard view={view} />,
		onClose: () => {
			onClosed();
			const button = portrait();
			if (button?.isConnected) button.focus({ preventScroll: true });
		},
	});
}

/**
 * Opens the titles card over the workspace (titles S5), in the library book card's modal at the stage
 * card's width, named "Los títulos de <name>". However it closes (Escape, its close button, a choice, the
 * view closing), `onClosed` runs and the focus goes back to the plaque's title button, when it is still drawn.
 */
export function openTitlesCard(open: OpenCard, view: TitlesCardView, onChoose: (title: string) => void, lang: string, titleButton: () => HTMLElement | null, onClosed: () => void): CardModal {
	return open({
		label: view.ariaLabel,
		lang,
		className: 'dromos-titles-modal',
		content: <TitlesCard view={view} onChoose={onChoose} />,
		onClose: () => {
			onClosed();
			const button = titleButton();
			if (button?.isConnected) button.focus({ preventScroll: true });
		},
	});
}

/** The titles card's view, or `null` while there is no readable title or no character to show them for. */
function titlesCardFor(titles: TitlesReading | null, owner: string | null, title: string, today: string, t: Translator, failed: boolean): TitlesCardView | null {
	return titles !== null && titles.titles.length > 0 && owner !== null ? titlesCardView(titles, { name: owner, title }, today, t, failed) : null;
}

/** While the first game this device hears of is on its way, the character is loading. */
function panelState(character: CharacterShown, waiting: boolean, t: Translator): CharacterPanelState {
	if (character.kind === 'found') return { kind: 'found', view: characterCardView(character.character, t) };
	return character.kind === 'no-game' && waiting ? { kind: 'loading' } : character;
}

/** "Last known state · 2 h ago", with the time of the last quests fetched this session when there is one. */
function offlineBandText(quests: QuestSnapshot, now: Date, t: Translator): string {
	return quests.lastSyncedAt ? t('offline.band', { ago: agoText(minutesSince(quests.lastSyncedAt, now), t) }) : t('offline.band.never');
}

/**
 * After a change of screen (not on the first paint), scrolls the view back to the top and moves
 * the focus to the new screen's heading, or to `<main>` while that heading is not drawn yet. The
 * frame is searched, not `<main>`: on home the heading is the name on the plaque, outside it, and
 * on the other screens the plaque marks none, so the header card's title is the first.
 */
function useScreenFocus(screen: DromosScreen, frame: RefObject<HTMLElement>, main: RefObject<HTMLElement>): void {
	const shown = useRef(screen);
	useEffect(() => {
		if (shown.current === screen) return;
		shown.current = screen;
		const scroller = frame.current?.closest<HTMLElement>('.dromos-root');
		if (scroller) scroller.scrollTop = 0;
		const heading = frame.current?.querySelector<HTMLElement>('[data-screen-heading]') ?? main.current;
		heading?.focus({ preventScroll: true });
	}, [screen, frame, main]);
}

/** Whether the bar and the walker may move: not under reduced motion, nor where nothing runs (server rendering). */
function canAnimate(): boolean {
	return typeof window !== 'undefined' && !prefersReducedMotion();
}

function prefersReducedMotion(): boolean {
	return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Draws the home again every 30 s to keep the times current, but not while the view is out of sight (perf S5). */
function useClockTick(frame: RefObject<HTMLElement>): void {
	const [, setTick] = useState(0);
	useEffect(() => {
		const target = frame.current;
		return target ? startClockTick({ target, tick: () => setTick((tick) => tick + 1) }) : undefined;
	}, [frame]);
}

function useSettingsChange(subscribe: HomeScreenDeps['subscribeSettings']): void {
	const [, setVersion] = useState(0);
	useEffect(() => subscribe(() => setVersion((version) => version + 1)), [subscribe]);
}
