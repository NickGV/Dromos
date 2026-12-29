import type { Plugin } from 'obsidian';
import { createTranslator } from '../i18n';
import {
	HabiticaClient,
	HabiticaGameTaskSource,
	HabiticaGoldAccount,
	HabiticaRewardCatalog,
	HabiticaTagCatalog,
	HabiticaTaskCreator,
	HabiticaTaskStatusSource,
	type HabiticaCredentials,
} from '../adapters/habitica';
import { createObsidianHttp, timedHttp } from '../adapters/http';
import { DeviceGameMemory, DromosServer, gameAccount, ServerClient, type ServerConnection } from '../adapters/server';
import { newId } from '../adapters/newId';
import type { ViewVisibility } from '../application/diagnostics/probeResults';
import type { VaultReadProbe } from '../adapters/obsidian/performanceProbe';
import { createMarkdownRender, createOpenCardModal, createOpenSettings, createTodoPicker, currentDeviceKind, DromosSettingTab, renderIcon, repairDoneMessage, repairNothingMessage, RepairLedgerModal, isDesktopApp, linksOpenInObsidian, LocalDeviceStore, obsidianNoteLink, observeLongAnimationFrames, PerformanceReportModal, PluginSettingsStore, runPerformanceProbes, sampleFrames, showNotice, SystemClipboard, SystemClock } from '../adapters/obsidian';
import {
	artFolderPath,
	LedgerDevice,
	ledgerFolderPath,
	notePathIn,
	purseNotePath,
	shopNotePath,
	titlesNotePath,
	VaultAppNoteRepository,
	VaultBookRepository,
	VaultBriefingRepository,
	VaultCampaignRepository,
	VaultGameStateRepository,
	VaultLedgerRepository,
	VaultOfferRepository,
	VaultPaintingSource,
	VaultPurseRepository,
	VaultResourceRepository,
	VaultRulesRepository,
	VaultSkillRepository,
	VaultTitleRepository,
} from '../adapters/vault';
import { attributeSlowFrames, formatPerformanceReport, frameStats, PerfLog, timedMarkdownRender, timedMethod, BuyOffer, BuyReward, CampaignState, CheckServer, ChooseTitle, FinishReading, GameState, LinkExistingTask, LinkHabitToArea, LinkHabitToCampaign, LinkTaskToCampaign, LoadAvatar, LoadHome, LoadLibrary, LoadSceneArt, LoadShop, LoadTitles, LoadWeekReport, MarkResourceFinished, PayLevelBonus, QuestState, ReadReflection, ReadTakeaway, RepairLedger, RequestBriefing, ServedGame, StartReading, SyncCampaigns, SyncGame, SyncQuests } from '../application';
import type { Settings } from '../ports';
import { VIEW_TYPE_DROMOS, type ViewLifecycle } from '../ui/DromosView';
import type { HomeScreenDeps } from '../ui/containers/HomeScreen';
import { linkOutcomeView } from '../ui/presenters/linkOutcomeView';
import { readingOutcomeView, readingTodo } from '../ui/presenters/readingView';
import { resourceOutcomeView } from '../ui/presenters/resourceCardView';
import { rebuildMessage } from '../ui/presenters/rebuildView';
import { serverCheckText } from '../ui/presenters/serverCheckView';

/** What the plugin registers, built once per plugin load. */
export interface Dromos {
	readonly home: HomeScreenDeps;
	readonly settingTab: DromosSettingTab;
	/** Recomputes the notes from the ledger and answers with a toast; the open view follows. */
	readonly rebuildGame: () => Promise<void>;
	/** The live settings: reflects every change saved from the settings tab. */
	readonly settings: () => Settings;
	/** What the plugin recorded on this device while in use (perf-diagnostics S2). */
	readonly perfLog: PerfLog;
	/** Told when the Dromos view opens and closes; it starts the first-5-seconds frame sample. */
	readonly viewLifecycle: ViewLifecycle;
	/** Opens the performance report: measures this device and shows the text to copy (perf-diagnostics S1). */
	readonly showPerformanceReport: () => void;
	/** "Repair the ledger": shows what it would remove and removes it only on confirm (perf-improvements S1). */
	readonly repairLedger: () => Promise<void>;
}

/** How long the frames are sampled after the view opens (perf-diagnostics S2). */
const FRAME_SAMPLE_MS = 5000;

/**
 * Composition root: loads the settings and wires the adapters into the use cases.
 * One `QuestState` and one `CampaignState` live for the whole plugin session (D1, D3). The settings tab
 * only replaces the live settings: nothing syncs from there, because it fires on
 * every keystroke and Habitica allows 30 requests per minute; new values apply on
 * the next open or "Sincronizar".
 */
export async function createDromos(plugin: Plugin): Promise<Dromos> {
	const store = new PluginSettingsStore(plugin);
	let settings = await store.load();
	const credentials = (): HabiticaCredentials => ({
		userId: settings.habiticaUserId.trim(),
		apiToken: settings.habiticaApiToken.trim(),
	});
	const hasCredentials = (): boolean => {
		const { userId, apiToken } = credentials();
		return userId !== '' && apiToken !== '';
	};

	const settingsListeners = new Set<() => void>();
	const gameListeners = new Set<() => void>();
	const clock = new SystemClock();
	const state = new QuestState();
	const rules = new VaultRulesRepository(plugin.app, () => settings.vaultFolder);
	const repository = new VaultGameStateRepository(plugin.app, () => settings.vaultFolder, rules);
	// Per-device marks (the letter last opened, the levels whose bonus this device still owes) in Obsidian's local storage, never in the vault or data.json.
	const deviceStore = new LocalDeviceStore(plugin.app);
	// Passive timings kept in memory (perf-diagnostics S2); only the plugin loads reach the device store.
	const now = (): number => performance.now();
	const perfLog = new PerfLog({ now, clock, store: deviceStore });
	const http = timedHttp(createObsidianHttp(), perfLog, now);
	const habitica = new HabiticaClient(http, credentials);
	// The user's own server (M14): one read of the game for every screen, remembered on this device.
	const connection = (): ServerConnection => ({ address: settings.serverAddress, userId: settings.serverUserId, key: settings.serverKey });
	const isServerConfigured = (): boolean => [settings.serverAddress, settings.serverUserId, settings.serverKey].every((value) => value.trim() !== '');
	const server = new DromosServer(new ServerClient(http, connection), newId);
	const checkServer = new CheckServer({ server, isConfigured: isServerConfigured });
	const game = new ServedGame({ server, memory: new DeviceGameMemory(deviceStore), clock, account: () => gameAccount(connection()), now });
	const campaignState = new CampaignState();
	const campaignRepository = new VaultCampaignRepository(plugin.app);
	const vaultFolder = (): string => settings.vaultFolder;
	// One note per month and device (perf-improvements S1): this device's name is made on its first write and kept in the device store.
	const ledgerDevice = new LedgerDevice(deviceStore, currentDeviceKind, Math.random);
	const ledger = new VaultLedgerRepository(plugin.app, notePathIn(vaultFolder, ledgerFolderPath), () => ledgerDevice.name(), () => clock.today());
	const repairLedger = new RepairLedger({ ledger });
	// One campaigns sync for the session: it also brings the streaks of the areas' reading habits (ADR-017),
	// and reads the ledger only to tell a completed to-do Habitica forgot from a deleted one (ADR-021).
	const syncCampaigns = new SyncCampaigns({
		repository: campaignRepository,
		areas: campaignRepository,
		source: new HabiticaTaskStatusSource(habitica, undefined, deviceStore),
		ledger,
		clock,
		state: campaignState,
		hasCredentials,
	});
	const sendDeps = {
		repository: campaignRepository,
		creator: new HabiticaTaskCreator(habitica),
		tags: new HabiticaTagCatalog(habitica),
		// Sent to the user's own Habitica account inside the task's notes, as a Markdown link Habitica makes clickable.
		noteLink: (path: string) => obsidianNoteLink(createTranslator(settings.language)('link.openInObsidian'), plugin.app.vault.getName(), path),
		// "Enviar de nuevo" replaces only an id the last sync found deleted in Habitica (ADR-021).
		deleted: (habiticaId: string) => syncCampaigns.isDeleted(habiticaId),
	};
	const books = new VaultBookRepository(plugin.app);
	// The archive's resources (ADR-018): read with the books; Dromos writes only `finished`.
	const resources = new VaultResourceRepository(plugin.app);
	const startReading = new StartReading({
		repository: books,
		creator: sendDeps.creator,
		tags: sendDeps.tags,
		clock,
		readingTodo: (book) => readingTodo(book, createTranslator(settings.language), sendDeps.noteLink),
	});
	const finishReading = new FinishReading({ repository: books, clock });
	// "Marcar como leído" on a resource of the archive (M8 S6): writes only `finished`, no request, no XP.
	const markResourceFinished = new MarkResourceFinished({ repository: resources, clock });
	const linkAreaHabit = new LinkHabitToArea(sendDeps);
	// One renderer for the briefing and the book card: both draw note text as Obsidian does.
	// Each render is measured for the performance report (perf S11): the letter's, and the book card's.
	const renderMarkdown = timedMarkdownRender(createMarkdownRender(plugin.app), perfLog);
	// Opens a note in another tab; the campaigns' "Open note" and the book card's "Abrir la nota".
	const openNote = (path: string): void => {
		const file = plugin.app.vault.getFileByPath(path);
		if (file) void plugin.app.workspace.getLeaf('tab').openFile(file);
	};
	// The Shop (M10, ADR-019): Habitica's gold and the user's own rewards, read on open and on Sync.
	const goldAccount = new HabiticaGoldAccount(habitica);
	const rewardCatalog = new HabiticaRewardCatalog(habitica);
	// The purse (M10 S3): every purchase and level bonus, written once Habitica confirms it.
	const purse = new VaultPurseRepository(plugin.app, notePathIn(vaultFolder, purseNotePath), () => clock.today());
	// Esdras's offers (M10 S2): Shop.md, which only Esdras writes; Dromos reads it with the shop.
	const offers = new VaultOfferRepository(plugin.app, notePathIn(vaultFolder, shopNotePath));
	// The titles Esdras grants (ADR-020): Titles.md, which only Esdras writes; Dromos reads it on open and after each sync.
	const titles = new VaultTitleRepository(plugin.app, notePathIn(vaultFolder, titlesNotePath));
	const gameState = new GameState();
	// The user's paintings in `<Dromos folder>/Arte/` (own-art S1, shop-art S1): the Library's scenes and the Shop's stall, read on open and on Sync.
	const paintingSource = new VaultPaintingSource(plugin.app, notePathIn(vaultFolder, artFolderPath));
	const sceneArt = new LoadSceneArt({ source: paintingSource });
	const skills = new VaultSkillRepository(plugin.app, vaultFolder);
	const appNotes = new VaultAppNoteRepository(plugin.app);
	// Not wrapped by `timedMethod`, so the report's own probe never lands in the use-case timings it prints.
	const loadAvatar = new LoadAvatar({ characters: repository, skills, ledger, campaigns: campaignRepository, books, rules, clock });
	const syncGame = new SyncGame({
		skills,
		ledger,
		characters: repository,
		campaigns: campaignRepository,
		rules,
		source: new HabiticaGameTaskSource(habitica),
		clock,
		state: gameState,
		hasCredentials,
		// The gold of each new level (M10 S3), paid after a sync's notes are written, never twice.
		bonus: new PayLevelBonus({ gold: goldAccount, purse, rules, clock, hasCredentials, store: deviceStore }),
	});

	// The view's own copy of the campaigns sync is timed; `sendDeps` keeps the original for `isDeleted` and `openTodos`.
	const timedSyncCampaigns = timedMethod(syncCampaigns, 'execute', 'syncCampaigns', perfLog, now);
	const viewLifecycle = createViewLifecycle(perfLog, plugin.manifest.id, () => plugin.app.workspace.layoutReady);
	// The report's vault reads (S3) reuse the repositories above, each once; none of them touches Habitica.
	const vaultReads: readonly VaultReadProbe[] = [
		{ name: 'markdown files', run: () => Promise.resolve({ count: plugin.app.vault.getMarkdownFiles().length }) },
		{
			name: 'ledger rows',
			run: async () => {
				const { rows, unreadable } = await ledger.readAll();
				return { count: rows.length, unreadable: unreadable.length };
			},
		},
		{
			name: 'skills',
			run: async () => {
				const { skills: listed, invalid } = await skills.list();
				return { count: listed.length, unreadable: invalid.length };
			},
		},
		{ name: 'campaigns active', run: async () => ({ count: (await campaignRepository.listActive()).length }) },
		{ name: 'campaigns completed', run: async () => ({ count: (await campaignRepository.listCompleted()).length }) },
		{ name: 'areas', run: async () => ({ count: (await campaignRepository.listAreas()).length }) },
		{ name: 'books', run: async () => ({ count: (await books.list()).length }) },
		{ name: 'resources', run: async () => ({ count: (await resources.list()).length }) },
		{
			name: 'app notes',
			run: async () => {
				const notes = await appNotes.read();
				return { count: notes.kairos.length + notes.cheshbon.length };
			},
		},
		{
			name: 'avatar read (end to end)',
			run: async () => {
				await loadAvatar.read();
				return { count: null };
			},
		},
	];
	const viewVisibility = (): ViewVisibility => {
		const leaves = plugin.app.workspace.getLeavesOfType(VIEW_TYPE_DROMOS);
		if (leaves.length === 0) return 'not open';
		return leaves.some((leaf) => leaf.view.containerEl.isShown()) ? 'visible' : 'hidden';
	};

	return {
		home: {
			// Esdras's portrait in his letter (letter-art S2), read with the Library's and the Shop's paintings.
			sceneArt,
			// The painted walker on the road (landscape-art S9), from the same art folder.
			walkerArt: sceneArt,
			loadHome: timedMethod(new LoadHome({ repository, briefings: new VaultBriefingRepository(plugin.app, vaultFolder), state }), 'execute', 'loadHome', perfLog, now),
			syncQuests: timedMethod(new SyncQuests({ game, clock, state, isConfigured: isServerConfigured }), 'execute', 'syncQuests', perfLog, now),
			// The view syncs through the timed proxy; the rebuild command below keeps the original instance.
			syncGame: timedMethod(syncGame, 'execute', 'syncGame', perfLog, now),
			gameSnapshot: () => gameState.snapshot(),
			// The figure on the plaque and the road (M11 S1) and the stage card it opens (stage-card S1): the same notes the game reads, no request.
			loadAvatar: timedMethod(loadAvatar, 'read', 'loadAvatar.read', perfLog, now),
			openCard: createOpenCardModal(plugin.app),
			// The titles (titles S5): read from the vault, no request; choosing one writes only `title` in Character.md.
			loadTitles: timedMethod(new LoadTitles({ titles }), 'execute', 'loadTitles', perfLog, now),
			chooseTitle: new ChooseTitle({ titles, characters: repository }),
			// The card "Your week" (app-reports S1-S3): the notes Kairos and Cheshbon write, read by type, never written; no request.
			loadWeekReport: timedMethod(new LoadWeekReport({ notes: appNotes, clock }), 'execute', 'loadWeekReport', perfLog, now),
			dismissGameEvents: () => gameState.dismissEvents(),
			takeGameAnnouncements: () => gameState.takeAnnouncements(),
			notify: showNotice,
			renderMarkdown,
			renderIcon,
			// The job runs in OpenCode on the desktop: on a phone there is nowhere to paste the command.
			requestBriefing: isDesktopApp() ? new RequestBriefing(new SystemClipboard()) : null,
			// The signpost's settings plank opens this plugin's tab; hidden where Obsidian has no settings window.
			openSettings: createOpenSettings(plugin.app, plugin.manifest.id),
			questSnapshot: () => state.snapshot(),
			clock,
			deviceStore,
			// Each scene says which painting it shows; the report decodes those files and no others (perf S8).
			paintingReporter: perfLog,
			// The home's first render says how long it took, for the report (perf S11).
			workReporter: perfLog,
			translator: () => createTranslator(settings.language),
			language: () => settings.language,
			subscribeSettings: (onChange) => {
				settingsListeners.add(onChange);
				return () => void settingsListeners.delete(onChange);
			},
			subscribeGame: (onChange) => {
				gameListeners.add(onChange);
				return () => void gameListeners.delete(onChange);
			},
			campaigns: {
				syncCampaigns: timedSyncCampaigns,
				linkTask: new LinkTaskToCampaign(sendDeps),
				linkHabit: new LinkHabitToCampaign(sendDeps),
				// "Vincular existente" (issue #11): the to-dos the campaign sync listed; writes only the id, sends nothing.
				linkExisting: new LinkExistingTask({ repository: campaignRepository, openTodos: () => syncCampaigns.openTodos() }),
				pickTodo: createTodoPicker(plugin.app),
				campaignSnapshot: () => campaignState.snapshot(),
				staleAfterDays: () => settings.staleAfterDays,
				openNote,
				clock,
			},
			// "Empezar a leer", "Terminar" (M7 S3, S4), a resource's "Marcar como leído" (M8 S6) and a habit's "Enviar a Habitica" (ADR-017) or "Enviar de nuevo" (ADR-021) toast their outcome; the screen reads again after.
			library: {
				loadLibrary: timedMethod(new LoadLibrary({ books, resources }), 'execute', 'loadLibrary', perfLog, now),
				sceneArt,
				readReflection: new ReadReflection({ books }),
				renderMarkdown,
				startReading: async (path) => showNotice(readingOutcomeView(await startReading.execute(path), createTranslator(settings.language)).message),
				finishReading: async (path) => showNotice(readingOutcomeView(await finishReading.execute(path), createTranslator(settings.language)).message),
				readTakeaway: new ReadTakeaway({ resources }),
				markResourceFinished: async (path) => showNotice(resourceOutcomeView(await markResourceFinished.execute(path), createTranslator(settings.language)).message),
				// With the Web viewer taking external links, a card's link closes the card so the page opens as a tab (M8 S9).
				linksOpenInObsidian: () => linksOpenInObsidian(plugin.app),
				habits: {
					snapshot: () => campaignState.snapshot(),
					sync: timedSyncCampaigns,
					send: async (areaPath, title) => showNotice(linkOutcomeView(await linkAreaHabit.execute(areaPath, title), createTranslator(settings.language)).message),
					resend: async (areaPath, title) => showNotice(linkOutcomeView(await linkAreaHabit.resend(areaPath, title), createTranslator(settings.language)).message),
				},
				openCard: createOpenCardModal(plugin.app),
				openNote,
				clock,
			},
			// The Shop (M10 S1, S4): a purchase is confirmed in a card first, and its outcome is a toast.
			shop: {
				loadShop: timedMethod(new LoadShop({ gold: goldAccount, rewards: rewardCatalog, tags: sendDeps.tags, purse, offers, store: deviceStore, clock, hasCredentials }), 'execute', 'loadShop', perfLog, now),
				buyReward: new BuyReward({ rewards: rewardCatalog, gold: goldAccount, purse, clock, hasCredentials }),
				buyOffer: new BuyOffer({ rewards: rewardCatalog, gold: goldAccount, purse, store: deviceStore, clock, hasCredentials }),
				openCard: createOpenCardModal(plugin.app),
				notify: showNotice,
				sceneArt,
			},
		},
		settings: () => settings,
		perfLog,
		viewLifecycle,
		showPerformanceReport: () =>
			new PerformanceReportModal(plugin.app, {
				t: createTranslator(settings.language),
				clipboard: new SystemClipboard(),
				produce: async (progress, signal, win) => {
					const probes = await runPerformanceProbes(win, { pluginVersion: plugin.manifest.version, paintings: () => paintingSource.list(), paintingsShown: () => perfLog.snapshot().paintings, vaultReads, viewVisibility }, progress, signal);
					return formatPerformanceReport({ generatedAt: clock.now().toISOString(), perf: perfLog.snapshot(), probes });
				},
			}).open(),
		repairLedger: async () => {
			const t = createTranslator(settings.language);
			let plan;
			try {
				plan = await repairLedger.plan();
			} catch {
				showNotice(t('repair.failed'));
				return;
			}
			if (plan.removable.length === 0) {
				showNotice(repairNothingMessage(plan, t));
				return;
			}
			new RepairLedgerModal(plugin.app, {
				t,
				plan,
				confirm: () => {
					repairLedger.apply(plan).then(
						(removed) => {
							showNotice(repairDoneMessage(removed, t));
							gameListeners.forEach((listener) => listener());
						},
						() => showNotice(t('repair.failed')),
					);
				},
			}).open();
		},
		rebuildGame: async () => {
			const outcome = await syncGame.rebuild();
			showNotice(rebuildMessage(outcome, createTranslator(settings.language)));
			gameListeners.forEach((listener) => listener());
		},
		settingTab: new DromosSettingTab(
			plugin.app,
			plugin,
			store,
			(next) => {
				settings = next;
				settingsListeners.forEach((listener) => listener());
			},
			async () => serverCheckText(await checkServer.execute(), createTranslator(settings.language)),
		),
	};
}

/**
 * Records the view opening (with how long Obsidian's window had been running and whether its layout was
 * ready, perf S8) and closing, and the frames of its first {@link FRAME_SAMPLE_MS} in the view's own window,
 * with the long animation frames seen in that same window where the WebView reports them. Closing early
 * records what was sampled; nothing here ever throws into the view.
 */
function createViewLifecycle(perfLog: PerfLog, pluginId: string, layoutReady: () => boolean): ViewLifecycle {
	let sampling: { readonly controller: AbortController; readonly done: Promise<void> } | null = null;
	return {
		opened: (win) => {
			try {
				perfLog.viewOpened({ sinceStartSeconds: win.performance.now() / 1000, layoutReady: layoutReady() });
				const openedMs = perfLog.now();
				sampling?.controller.abort();
				const controller = new AbortController();
				const longFrames = observeLongAnimationFrames(win, pluginId);
				const done = sampleFrames(win, FRAME_SAMPLE_MS, controller.signal).then(
					(stamps) => {
						const frames = longFrames.stop();
						// Dromos's own work that began in the window; each is listed from the opening, and overlaps the frames on the same clock.
						const works = perfLog.works().filter((work) => work.startMs >= openedMs && work.startMs <= openedMs + FRAME_SAMPLE_MS);
						const fromOpening = works.map((work) => ({ ...work, startMs: work.startMs - openedMs }));
						if (stamps.length >= 2) perfLog.viewFrames(frameStats(stamps), longFrames.supported ? { supported: true, frames: attributeSlowFrames(stamps, frames, works) } : { supported: false }, fromOpening);
					},
					() => {
						longFrames.stop();
					},
				);
				sampling = { controller, done };
			} catch {
				// Measuring never breaks the view.
			}
		},
		closed: () => {
			try {
				const current = sampling;
				sampling = null;
				if (!current) return perfLog.viewClosed();
				// After the sample is recorded, so the log reads opened, frames, closed.
				current.controller.abort();
				void current.done.then(() => perfLog.viewClosed());
			} catch {
				// Measuring never breaks the view.
			}
		},
	};
}
