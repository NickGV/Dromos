# M14 H3: the plugin on the own API

Objective: Dromos reads and plays the game through `dromos-api` instead of Habitica, and gains the task actions it lacks today. It is milestone H3 of M14: the decisions and the user's words are in the master document, `m14-own-backend.md` (S3, S15, S17, S19, S20, S25 there); this document adds what each task needs to be built.
Branch `feat/h3-plugin` from `develop`, in the worktree `../dromos-worktrees/m14`. Delivery: `ask-on-risk`; a verified task is merged into the local `develop`; nothing is pushed, tagged or installed in the real vault without the user's go-ahead. Runner: Vitest (`npm test`), then `npm run lint` and `npm run build`. The contract is the one `dromos-api` serves at `/v1/openapi.json`, frozen at the end of H2.

## Specs

- **S1 One truth at a time.** On `develop` the plugin stops asking Habitica in the same task that starts reading the server: XP and gold from two places would be two truths. The code of Habitica goes away with it. Version 1.x stays on `main` for the devices until the cutover (master S25).
- **S2 Settings.** Server URL, user id and key, the key in a masked field (master S3, S20). The key lives only in `data.json` (ADR-007), and never reaches the console, a note, an error or the performance report. The URL must be `https`; `http` is accepted only for `localhost`, to try it against a local server. A button checks the connection with `GET /v1/me` and says whose key it is and whether it can read, play and edit. Assumption: the two credentials of Habitica stay in `data.json`, unread, until H7, so going back to 1.x inside the 14 days of master S25 needs nothing typed again.
- **S3 Client.** One HTTP client over the injected function of today (`requestUrl` with `throw: false`): the two headers, `content-type` and an `idempotency-key` on every write, a timeout, and the answers checked before they are used. A failure is typed: offline, unauthorized, forbidden, rate limited (with its wait), not found, conflict (with its reason), not valid, unavailable. Each one has its text in both languages.
- **S4 One request for the home.** `GET /v1/state` answers the quests, the character, the skills, the gold, the rewards, the tags and the rules. A sync asks it once and every screen reads that answer, instead of the five requests of today. Still no polling: on opening and on the button.
- **S5 The last state stays on the device.** Saved after each answer in the device store, never in the vault. Opening shows it at once, with its hour, and the answer replaces it. Without a connection it is what the screens show (master S20: "last saved state"). With another user or server in the settings it is not used.
- **S6 What the screens read.**
  - From the state: quests with their streaks, level, XP and stats, skills with their XP, level and rank, the price of each quest, gold, rewards, the first day, the completions of all time, and the to-dos done with each skill.
  - From `GET /v1/ledger`: the Chronicle, the weekly history and the recent entries of a skill. A range has 366 days at most, so a longer history is asked in parts.
  - From the notes, as today: campaigns, books, areas, stages, the requirements, names and ranks of the skills, offers, titles, the letter, and the notes of Kairos and Cheshbon.
  - `Character.md` gives only `name`, and the ledger notes, `Purse.md` and the progress in the skill notes are not read any more (master S19).
- **S7 What the plugin tells the server.** The unlock of a skill, with its stat and its day (`PUT /v1/skills/{skill}`), when its requirements are met: the evidence is counted by the plugin, because it joins the game with the campaigns and the books (master S15). The rules of `Rules.md`, when they are not the ones the server holds. The chosen title. Each one only when it differs from the state.
- **S8 Levels and unlocks are announced once,** whoever caused them: comparing the state with the last one the device saw, so what Kairos or Esdras did is told too. The gold of a level is paid by the server.
- **S9 Linked tasks.** The ids in the notes (`habitica_id` in campaigns, areas and books) keep their name and their value, as the opaque id of the task (master S19). `GET /v1/tasks?ids=` says of each one whether it is open, done and when, its streak, or deleted. A to-do that was done stays done after it is deleted (ADR-021). An id the server does not know counts as deleted, as a 404 of Habitica does today.
- **S10 Creating and linking.** A campaign task, a habit and a reading become tasks with the id chosen by the plugin, so a retry never makes two. Their skill goes as the tag `skill/<id>`, their link to the note stays in the task's notes.
- **S11 The Shop.** Rewards and offers are bought with `POST /v1/purchases`; the server refuses what the gold cannot pay and an offer already bought. No reward is created and deleted to buy an offer, and nothing is written in `Purse.md`. The rewards that Kairos made for itself in Habitica do not exist here.
- **S12 Actions on the quest list** (master S20: "complete, undo, edit, delete, reschedule, tick a checklist item, score a habit, create a free task"). Completing shows at once and what came of it (XP, gold, level, streak) when the server answers. A daily of yesterday can still be marked "hasta el final de hoy" (master L8). Deleting asks first. How they look and where they go is designed before building them, on the phone first.
- **S13 Without a connection** (master S20: "a queue of pending writes"). Actions on tasks wait on the device, in order, with the idempotency key they were born with and the date of their day, and go out before the next state is asked. The screen shows them as done and says how many wait. One the server refuses (the day is closed, the task was deleted) is dropped and told, never retried for ever. Buying needs a connection: the balance belongs to the server.
- **S14 The copy in the vault** (master S19): a switch, off by default, on one device. It writes the ledger in `YYYY-MM.server.md` with only the rows that did not come with the import, the purse appended with its columns of today, and the progress fields of `Character.md` and the skill notes. The notes of before the cutover are never touched. Open: how the purse shows the entries of tasks, streaks, habits and the opening, which its two kinds of today do not name; to agree with the contract of the vault before building it.
- **S15 Texts, documents and version.** No text of the interface, README or guide names Habitica as something the plugin uses, except the guide to move from it. `README.md` declares the server as the external service, what is sent to it and when. The version is prepared as 2.0.0 and not tagged (master S20, S24).
- **S16 What must not get worse.** The screens, the performance of opening on the phone and the two languages stay as they are where this document does not say otherwise.

## Tasks

| Task | Specs | What | Route | Status |
|---|---|---|---|---|
| T3.1 | S2, S3 | Settings, connection check, client and typed failures | inline; then an independent verifier (Risk item 2: a secret) | done: `8c054ce`, verified, its two findings corrected in the commit of L5 |
| T3.2 | S4, S5 | The state of the server, asked once and kept on the device | inline | done: the commit of L6; no screen uses it until T3.3 |
| T3.3 | S1, S6-S9, S11 | The screens read the server; unlocks, rules and title go to it; the Shop reads and buys; Habitica out of the reads | inline, in slices on one branch; then an independent verifier (Risk item 3), together with T3.4 | written: `cbf7dbf`, `31783f5`, `4ea97e9`, `f165a57`, `ea1552b`, `fbd1eb7`; verified with T3.4 (L9) |
| T3.4 | S1, S10 | Creating and linking on the server; the code of Habitica is deleted | inline | written: `d9b5ee0`, `cc7e5ab`; verified (L9) |
| T3.5 | S12 | Actions on tasks: design on the phone, then the list | inline, in slices on `feat/h3-actions` | done: `3f396f0`, `43755c7`, `4c47205`, `167bbdc`, `095e9b2` (L10, L11) |
| T3.6 | S13 | The queue without a connection | inline, on `feat/h3-offline`; then an independent verifier (Risk item 4) | done: `2930aba`, `76162a8`, `eae6435` and the commit of L15; verified (L14, L15) |
| T3.7 | S14 | The copy in the vault | to decide; Risk item 1 | pending |
| T3.8 | S15, S16 | Texts, documents, fixtures and version 2.0.0 | inline | pending |

T3.3 and T3.4 leave `develop` without a working game between them only on the branch: they are merged together.

## Log

- **L1 (2026-12-29), the request.** The user approved the M14 plan with "Start the plan" and "el plan me parece bien y el stack"; the original request is L1 of the master document. H3 in the plan: "plugin sobre la API: primero adaptadores, luego acciones de tareas, sin conexión y copia al vault."
- **L2 (2026-12-29), map of the plugin** (read-only explorer, paths under `src/`; counts from names, not coverage).
  - The seven ports are called from `SyncQuests`, `SyncGame`, `SyncCampaigns`, `LinkTaskToCampaign`, `sendHabit`, `StartReading`, `LoadShop`, `BuyReward`, `BuyOffer` and `PayLevelBonus`. Master S15 says they get a new adapter; that is not enough. `findByAlias` and `setGold` have no meaning on the server, and the repositories of the ledger, the purse, the character and the skills change too.
  - The rules that leave: `SyncGame` (rows, XP, levels, stats, streaks), `PayLevelBonus`, the purse of `BuyReward` and `BuyOffer`, `RepairLedger` and the rebuild command.
  - Today a sync asks Habitica separately for quests, the game, the campaigns and the shop, and keeps everything in memory: nothing survives a restart (`ui/containers/HomeScreen.tsx:357-404`).
  - The quest list has no action and no link to Habitica; habits are shown nowhere. A row is not a button by design (`ui/molecules/QuestItem.tsx:10`).
  - Settings have no version and no migration; a field that is missing takes its default (`adapters/obsidian/PluginSettingsStore.ts:18-38`).
  - 222 test files; by name, 51 touch links, 41 the sync, 34 the shop and the purse, 30 the seven ports.
  - What it showed that the server lacked was added before its contract froze: a date in complete and undo, the first day and the counts of all time, the rows that came with the import, and the to-dos Habitica has forgotten (`h2-engine.md` L18 in `dromos-api`).
- **L3 (2026-12-29), decided here, not said by the user.** Buying waits for a connection (S13). The credentials of Habitica stay unread until H7 (S2). An id the server does not know counts as deleted (S9).
- **L4 (2026-12-29), T3.1 written.** The HTTP function moved out of the adapter of Habitica to `adapters/http`, because that folder goes away in T3.4. `adapters/server` holds the client, the reading of the address and `DromosServer`; `ports/GameServer.ts` and `ports/GameServerError.ts` are what the rest of the plugin sees.
  - A 404 or a 403 without the error of the contract is `unexpected`, not `not-found`: another site at that address must never read as a deleted task (S9). A 500 is `unavailable`: the same request can be sent again.
  - The performance report shows neither the host of the server nor the names of skills, rewards and keys in a path.
  - Existing behavior touched: the timed HTTP function and the settings store, both with their tests of before unchanged except for the new fields.
- **L5 (2026-12-29), T3.1 verified.** S2 and S3 hold on about 30 spellings of an address, on answers that are not of the contract and on a `data.json` of 0.37.0. Two findings, both with a server that answers something odd, corrected after a failing test: an error type named like a property every object has gave a failure without a text, and a reason or a field that repeated the key kept it in the error. Known and accepted: `requestUrl` follows redirects by itself, so the address typed has to be one the user trusts.
- **L6 (2026-12-29), T3.2 written.** `ServedGame` (application) is what the screens will read: one request for all of them while the answer is on its way and 5 seconds after it, as the client of Habitica does today, and the last answer in the device store under `server-game`. An answer that a write left old is given to who asked and not remembered.
  - The ledger is asked for the last 366 days in one request, and only when `version` has changed since the rows the device has: on most syncs there is no second request. The recent entries of a skill are looked for in that year.
  - Only the last account is remembered. What the device kept is read with the same care as an answer, so an older version's copy that no longer fits is dropped.
  - The examples in `test/fixtures/server` are real answers of the server, run in memory with an invented game.
- **L7 (2026-12-29), T3.3 written.** What was decided on the way, none of it said by the user:
  - The screens show the last game the device heard of before the answer arrives, and keep it when there is none; without an answer nothing is sold or announced. The first game a device hears of announces nothing.
  - A skill unlocked by hand in its note is not read any more (S6): only its requirements unlock it, and a manual requirement is confirmed in the note as before.
  - `Rules.md` is sent only when it exists, has no field that cannot be read and says something the server does not hold. A level that moves because the curve changed is not celebrated.
  - An id in a note that is not one of a task (another format) reads as missing and is never asked, because one of them spoils the whole question; `null` or a day of deletion reads as deleted (corrected in L9 for a to-do that was done).
  - The Shop moved whole, reading and buying, so S11 was done here and not in T3.4. A purchase without an answer is sent once more with the same key; if there is still none, the message says to look at the last purchases, and the Shop is read again.
- **L8 (2026-12-29), T3.4 written.** A campaign task, a habit and a reading go through `SendTask`: the id is chosen by the plugin and kept, while Obsidian is open, until the note has it. Sending again what got no answer, or what could not be written in the note, finds the same task. After closing Obsidian that memory is lost; the queue of T3.6 is where it can outlive it.
  - The fields of the Habitica credentials left the settings tab; their values stay in `data.json`, unread, until H7 (S2).
  - The client, its mappers, its fixtures and the script that recorded them were deleted here, so T3.8 has only the documents that name them: `CLAUDE.md`, `README.md` and `docs/`.
  - The second copy of the rules left the domain: rows of a completion, streak bonuses, totals, level bonuses, the unlock from the note. The repositories of the ledger and the purse in the vault stay without a use until T3.7 decides what the copy needs.
  - Open, to ask the user in T3.5: rewards were created and edited in Habitica. The server creates and deletes them (`/v1/rewards`) and does not edit them, and no spec names a screen for it.
- **L9 (2026-12-29), T3.3 and T3.4 verified.** An independent verifier played the use cases of the plugin against the code of `dromos-api` in memory, with its database and its clock: every spec held but S16, with no blocker. Corrected, each after a failing test, and the cases that had failed were played again the same way:
  - A to-do done and then deleted read as deleted, so its campaign went back and "Send again" could have paid it twice. It reads as done, as before this milestone (ADR-021). The test written here had the wrong rule.
  - A write took any 200 for an answer of the server. Now the answer has to be the one of the contract, or nothing is written in the note.
  - A purchase without an answer whose second try was turned away (too many requests, the key) said that nothing had been bought. It says that nobody answered.
  - The Shop said "Nothing bought yet" on a device that has never known the purchases. It says that it does not know yet.
  - A part asked while the account changed in the settings could be kept as the other account's. It is not kept.
  - Known and accepted: the ledger and the purse are asked for the last 366 days and never further back (S6 says in parts); L6 has why.
- **L10 (2026-12-29), T3.5 begun: the design, and its first half written.** Decided here, on the phone first, not said by the user:
  - The circle of a row is the checkbox, 44px to touch, and the rest of the row does nothing yet. A subtask is a checkbox in its whole line. A to-do done today stays in the list, last, so it can be taken back.
  - What came of it goes in a quiet line under the list ("Read: done · +10 XP · +2 gold · streak of 4 days"), where it moves no row, with "Undo". A folded list keeps the quest just touched in sight, or its check would never be seen.
  - The dailies left from yesterday have a panel of their own above the list, only while there are any.
  - What was done and the last state may not hold is laid over it by the version each play left (`PendingPlays`), so a sync that asked before and answers after takes nothing back. The queue of T3.6 builds on it.
  - Next: the title opens a card to edit, reschedule and delete, the same card makes a new quest, and habits get a filter of their own with their + and -.
  - Seen in Chrome at 390px with the real home screen over the server in memory: complete, take back, yesterday, tick.
- **L11 (2026-12-29), T3.5 done: the card and the habits.** Risk: none (deleting asks first and the server keeps the task and what it earned; no contract others use changed). Decided here, not said by the user:
  - The title of a quest opens a card over the workspace, and the last line of the panel, "New quest", opens an empty one, which starts as the kind of the filter being looked at. The kind cannot be changed later: the server does not allow it.
  - Saving sends only the fields that changed, so what another device changed in the rest stays. A subtask that stays keeps its id, and with it its tick. A new quest has its id from the moment the card opens: sent again after a lost answer it is still one, with the last thing written.
  - Closing the card drops what was not saved. What fails after closing it is told under the list.
  - Habits show only under a filter of their own, only while there are any, and are of no day. Each button says the gold it moves, from the rules. The server takes no score back, so there is no undo and the buttons wait while a score is on its way: a double tap counts once.
  - The card writes habits too. Without it, a habit that came from Habitica could not be changed or deleted anywhere once Habitica is gone.
  - A new level is told by the ceremony that was already there: the game is read again when the last play has its answer.
  - Rewards are not here. Whether they are made and deleted in the Shop was asked to the user and is still open.
  - Checks: 2850 tests, types clean, lint with its 4 known warnings, build. In Chrome at 390px over the server in memory: write, change, reschedule, delete, score, a double tap, light and dark; nothing under 42px to touch and no page errors. Not tried in Obsidian itself yet.
- **L12 (2026-12-29), T3.6 begun: how the queue works.** S13 says "actions on tasks", so everything of S12 waits: completing, undoing, ticking, scoring, and also writing, changing and deleting. Decided here, not said by the user:
  - A write is kept on the device before it is sent and leaves it only when the server has answered. The device's store is the only copy: every step reads it again, so a plugin that was reloaded in the middle neither loses a write nor writes over the ones of the new one. Sent twice, the same key makes it one.
  - One goes at a time, in order. A failure that says nothing of the write (no connection, a wrong key, too many requests, a server that cannot answer) stops the queue there and the rest wait. A refusal (gone, day closed, not allowed, not valid) drops that one, is told, and the next goes on. What was refused with nobody looking is kept until the home screen tells it.
  - They go out before every question for the state, whichever screen asks it, and when the device is back online with the home screen open.
  - Each belongs to its account: with another one in the settings it is neither shown nor sent, and waits for its own.
  - The server takes a to-do only as of today. One done before midnight and sent after it would be refused and the work lost, so it goes again as done the day it arrives. A daily keeps its day: that is what "the day is closed" is for.
  - A new subtask has its id from the device, so it can be ticked before the server knows it.
  - Known and accepted: a write that makes the server fail every time (a fault of the server, not a refusal) would hold the ones behind it until the server is mended.
- **L13 (2026-12-29), T3.6 written.** Risk: item 4 (what is sent, kept and shown at the same time). The tests of the queue were written before it and could only fail for its absence; the cases found later were seen to fail first.
  - `TaskOutbox` sends, `DeviceWriteQueue` keeps, and `withWrites` lays what waits over the state. `PendingPlays` is gone: what was done and the state does not hold yet is laid over it in the same place. The server port has one door for all of it, `send`, in the place of three.
  - The line under the list says "not sent yet", still with "Undo", and another says how many changes wait. Once they are out the first one goes away. A change that is refused with the home screen closed is told by a notice, or when the screen opens again.
  - Found while writing it. A device whose storage is full went on reading the old value it still held: what was removed from the queue would have come back. It gives the last value for as long as Obsidian is open. And when the queue went out but the game could not be read after it, the list went on showing the old one: it is drawn again.
  - Not in the queue: what is sent from a note (S10), which asks for a connection as before because the note needs the answer, and buying.
  - In Chrome at 390px, with the real queue over the storage of the page: done and written without a connection, closed, opened again without one, back online, and refused later. No page errors.
- **L14 (2026-12-29), T3.6 verified and corrected.** An independent verifier played the real queue, use cases and client against the code of `dromos-api` in memory, with its clock moved. S12 held, and S13 but for one case. Corrected in one batch, each after a failing test, and its probes were played again:
  - A habit made and scored without a connection, sent the day after, lost its score: for the server it was made the day it arrived. The score counts as of the day it arrives, since a habit is of no day. A daily does not move to another day, so its completion is still dropped, and now it says why ("it counts from the day your server got it") and not that the day is closed.
  - What the server had done but the game this device remembers did not hold yet lived only in memory: opened again before the game could be read, a quest that was done came back undone and a new one was missing, and could have been written twice. The queue keeps it on the device until the remembered game holds it.
  - The same was let go by an answer that the device then did not keep, so the next failed sync took a completion back on the screen. It was already so in T3.5.
  - A key that may only read dropped everything that waited. It says nothing of the writes, so they wait for the key to be mended. One made with such a key is refused at once, as before.
  - A completion of a daily that is deleted after it could be moved to today. Never now.
  - A subtask that is not there any more is told as such, and not as its task.
  - Known and accepted: with the storage of the device full the queue lasts only while Obsidian is open; two copies of the plugin alive at once can tell the same refusal twice; a refusal told takes the place of the line that offered "Undo".
- **L15 (2026-12-29), T3.6 checked again.** The same verifier played the corrections: L14 held, with one new blocker that the correction itself had brought. The answer to an old question could come after the answer to a later one, and then showed as undone a to-do that was done. An answer that is not of the latest question now gives way to the remembered game when that one is later (a test seen failing first); checked again, it holds. Known and accepted, besides L14:
  - With a key that may play but not edit, an edit that waits holds what is behind it, and the screen does not say that it is the key. Only the check in the settings does.
  - After the server is restored from a copy, its version goes back: something done just before can go on showing as done until the versions catch up or something else is written.
  - A late answer of the account that was in the settings before can show its quests until the next sync. It was already so.

