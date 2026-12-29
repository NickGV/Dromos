# M14: an own backend (`dromos-api`) replaces Habitica

Objective: Dromos, Kairos and Esdras stop depending on Habitica. An own API with its own database holds the game state (tasks, ledger, XP, levels, gold); the vault keeps the content. This is the master document of the milestone: it holds the decisions and the milestone list, and each milestone later gets its own ODD document in the repository it touches.
Branches: `develop` is the integration branch (created from `main` at `3a419f6`); H0 runs on `feat/m14-h0-design`, in the worktree `../dromos-worktrees/m14`. Delivery: `ask-on-risk`; nothing on `develop` is tagged or reaches a device before the cutover; push, pull request and merge only with the user's go-ahead. Runner in this repository: Vitest (`npm test`), then `npm run lint` and `npm run build`; `dromos-api` gets its own runner in H1.

## Specs

Scope and decisions, in the user's words:

- **S1 Goal.** "hacer nuestro propio backend y api alojada por nosotros con nuestra base de datos y demas, para dejar de guardar algunos datos en notas y ya guardarlas en nuestra base de datos, convinar nuestras otras aplicaciones con esta y sobretodo dejar de depender de habitica, realmente se puede decir que la idea es que hagamos como algo parecido a habitica, pero ya totalmente nuestro" (L1).
- **S2 One user.** "Solo yo" (L2). Every row still carries its owner, so more users later need no rewrite.
- **S3 Clients and keys.** "creo que seria principalmente solo el plugin, pero igual la api la tenemos que dejar asi como la de habitica con el usuario y una secret key para que programas como kairos la puedan utilizar tambien" (L2). One key per application, stored hashed, revocable, with the smallest permissions that application needs. The plugin's key stays only in `data.json` (ADR-007).
- **S4 Hosting.** "tengo a disposicion vercel, render, u otros gratuitos que no sean oracle" (L2). Hypothesis: Vercel Functions with Neon Postgres, confirmed only by measuring cold start and latency from Colombia (T0.4). The probe uses the user's personal Vercel account, never the company one: "Vos iniciás sesión, yo despliego" (L8). Cost target: zero.
- **S5 Applications.** "Kairos, Cheshbon, Esdras" (L2). Cheshbon does not use Habitica: nothing is required from it for the cutover.
- **S6 Stack.** Criterion: "para mi lo que mas pesa es que sea un backend que sirva al principio y tenga toda la posibilidad de crecer en un futuro de manera sostenible y casi que sin limite, tmabien que sea compatible con las nuevas tendencias como poder hacer un mcp, etc" (L6). Confirmed (L7): TypeScript, Postgres, Hono and Drizzle, as a modular hexagonal monolith: each module (tasks, ledger, gold, skills, keys) has its domain and use cases; HTTP, MCP and the database are adapters. The OpenAPI contract is generated from the code. The service is `dromos-api`, in a private repository: "dromos-api, privado" (L8).
- **S7 Branches and cutover.** "podemos de igual manera ir trabajando en dromos en la rama develop, al igual que kairos y cheshbon asi que no hay ningun problema con el cambio que se haga en un dia" (L4). M13 does not change: 1.0.0 ships with Habitica. M12 (1.1) ships from `main` while M14 advances on `develop`.
- **S8 Esdras.** "ve diciendole al claude llamado esdras para que el tambien sepa lo que estamos haciendo las investigaciones y demas" (L4). The vault notes of this milestone (ADR-025, the M14 milestone, the answers to Q010, Q014 and Q015, and the `RULES.md` line about the generated copy) are written by Esdras, and only when the user asks. This repository never writes them.

Rules of the game, on the server:

- **S9 XP does not change.** To-do 5/10/15/25 and daily 3/5/8/12 by difficulty, a streak bonus of 10 XP every 7 days, level curves `round(100 * level^1.5)` for the character and `round(100 * level^1.3)` for a skill.
- **S10 Day rollover.** At local midnight, in a named time zone (`America/Bogota`), computed on the first request of the day and day by day when several passed. A completion is dated when it happens. Yesterday's daily can be marked as done yesterday during the whole next day: "Sí, hasta el final de hoy" (L8). So a day becomes final 24 hours after it ends, and only then a missed daily resets its streak.
- **S11 No health.** "Sin vida: el exceso cuesta oro" (L5). A daily that was due and was not done resets its streak and nothing else.
- **S12 Gold, a new economy.** "Economía nueva desde cero" (L5), with the scale "Como hoy" (L9):
  - To-do 1/2/3/5 and daily 1/1/2/3 by difficulty (trivial, easy, medium, hard).
  - 5 gold for every 7 days of streak, next to the 10 XP.
  - 10 × level when the character levels up, paid by the server in the same transaction as the level-up, so two devices can never pay it twice.
  - Gold is a non-negative integer. No randomness, no hidden stat, no task ageing.
  - Starting balance on the cutover day: "Con el saldo de Habitica" (L9), rounded down to an integer.
  - The values live in `rules` and can be edited.
- **S13 Gold in Kairos. OPEN: the amounts are not decided.** What Kairos does today is in L10. Proposal, not accepted yet: staying under the limit pays 1 per application and day, a clean day pays 1, the focus block is Dromos's own daily and pays as a daily, and an overshoot costs 5 per application and day, never taking the balance below zero. Kairos reports only finished days and never re-evaluates them; the idempotency key per rule and day makes a retry charge once.
- **S14 Shop.** Prices stay integers, so the `Shop.md` contract (ADR-019) keeps its unit. An offer id is never reused: the server refuses to buy the same one twice.

Architecture:

- **S15 Who owns what.** The server owns the task engine, the day rollover, the ledger, XP, levels, stats, gold and the purse. The plugin owns the interface and everything that joins the game with vault content: campaigns, books, areas, stages and the evaluation of skill unlock requirements (it tells the server, which stores the date). The XP, level, ledger and streak rules move from the plugin to the server with their tests. The plugin keeps its ports: the seven that the Habitica adapter implements today (`TaskSource`, `GameTaskSource`, `TaskStatusSource`, `TaskCreator`, `TagCatalog`, `RewardCatalog`, `GoldAccount`) get a new adapter.
- **S16 Data.** `users` (named time zone, chosen title, state version), `api_keys`, `tasks` (an imported task keeps its current Habitica id), `checklist_items`, `tags`, `task_tags`, `ledger_events` (append-only), `purse_entries` (the balance changes in the same transaction), `skills` (id, unlock date, progress; name and requirements stay in the note), `rules`.
- **S17 API v1.** The whole state in one call; tasks (list, create, read by id or alias, edit, delete, complete, undo, score a habit, checklist); rewards (list, create, buy); gold (balance, movements with a reason); tags, ledger by date and by task, skills, purse, rules; a full export; key administration. Every write takes an idempotency key, so a retry never duplicates or charges twice. Completing returns the resulting XP, gold and level. Every response carries the state version. Errors are typed: unauthorized, rate limit, not found, conflict, validation. Requests are limited per key.
- **S18 MCP.** A remote, stateless `/mcp` endpoint inside the same API, built with the official MCP SDK's Hono integration. Esdras connects with a URL and its own key: tasks, checklist and tags, and reading the character, skills, ledger and purse. Plain HTTP stays as the fallback.

The vault:

- **S19 The database is the truth of the game; the vault is the truth of the content.**
  - The ledger, `Purse.md` and the progress fields of `Character.md` and `Skills/*.md` stop being the truth. A copy with today's shape (same notes and columns) is written by one device, the one where the user turns on a plugin switch that is off by default, and it is marked as generated.
  - The ledger notes that exist on the cutover day are imported and never touched or rewritten again. The new copy is `YYYY-MM.server.md`, holds only rows after the cutover, keeps the meaning of `habitica_id`, `source`, `n`, `skill` and `date`, and continues each task's `n` from the imported value.
  - The exported `Purse.md` keeps today's 8 rows and appends.
  - The frontmatter key `habitica_id` stays, as the opaque id of the task.
  - Campaign tasks stay defined in the campaign's README; Dromos creates them in the API and stores the id.
  - `kairos-day` gains no key for the gold an overshoot costs: "No, queda en la bolsa" (L8).

Work per application:

- **S20 Plugin, on `develop`, version 2.0.0** (it forces the user to set up a server): the API client and adapters; the task actions the quest list lacks today (complete, undo, edit, delete, reschedule, tick a checklist item, score a habit, create a free task); offline (last saved state and a queue of pending writes); settings (URL, user, key, the vault-copy switch); copy, docs and tests that name Habitica.
- **S21 Kairos, on `develop`:** a new adapter for its ten Habitica operations, the overshoot that costs gold instead of health, a credentials screen, its `event_key` as the idempotency key, and purchases that no longer need reconciling by balance.
- **S22 Deferred by the user:** phone reminders, "luego podriamos ver esta parte" (L5). They are lost at the cutover. Out of scope: several users, groups, pets, quests, health, a new mobile app.

Operation and safety:

- **S23 Operation.** A daily automatic backup outside the provider, encrypted, with a restore that was actually run before any real data is stored. HTTPS only, every input validated, logs without keys.
- **S24 Nothing leaks from `develop`.** Never tag on `develop`: `release.yml` publishes on any tag and does not look at the branch, so it gets that check. To verify: BRAT reads only published releases, not the default branch.
- **S25 Cutover, one day.** Last sync with 1.x on every device; final import (tasks, tags and streaks from Habitica; ledger and purse from the vault; the gold balance); verification (counts and levels equal to before); plugin 2.0.0 on the 4 devices, the new Kairos on phone and tablet, the MCP configuration of Esdras; a rollback window of 14 days in which the Habitica account is left untouched; then the cleanup.
- **S26 Acceptance of the import (H2).** After importing, the level and the XP per skill that the server computes equal what `Character.md` shows that day.

## Tasks

| Task | Specs | What | Route | Status |
|---|---|---|---|---|
| T0.1 | S7 | `develop` from `main`, the M14 worktree, this document | inline | done (L11), commit `a5e96ce` |
| T0.2 | S12 | Gold scale: simulation over the real ledger, then the user's choice | inline | done (L9) |
| T0.3 | S13 | Gold in Kairos: map what it does today, then the user's amounts | read-only explorer (mapping trigger), then a user decision | map done (L10); amounts pending |
| T0.4 | S4 | Hosting probe on Vercel + Neon: cold start and latency from Colombia | inline; needs the user's personal Vercel login | blocked on the login |
| T0.5 | S16-S18 | API v1 contract draft (OpenAPI) in `dromos-api` | inline | pending |
| T0.6 | S24 | Branch check in `release.yml`; verify what BRAT reads | inline, then an independent verifier (Risk item 5: release) | done: commits `391930f` and `68693a3` (L12, L14); BRAT checked (L13); merged into `develop` (L15) |
| T0.7 | S8, S19 | Vault notes | Esdras, when the user asks | pending |
| H1 | S3, S4, S6, S23 | `dromos-api`: repository, deploy, keys, a backup really restored | own ODD document there | pending |
| H2 | S9-S17, S26 | Engine: tasks, rollover, ledger, XP, gold, rewards, skills, importer; the contract freezes at the end | own ODD document there | pending |
| H3 | S15, S19, S20 | Plugin on the API: adapters, task actions, offline, vault copy | own ODD document here | pending |
| H4 | S13, S21 | Kairos on the API (parallel to H3) | own ODD document there | pending |
| H5 | S18 | Esdras: MCP endpoint and the `study-research` skill (parallel to H3) | with Esdras | pending |
| H6 | S25 | Rehearsal with imported data, then the cutover | here and in each repository | pending |
| H7 | S20, S21 | Cleanup: Habitica out of code and docs; then Cheshbon and reminders | here and in each repository | pending |

Forecast: H0 is documents and one CI check, well under 400 authored lines in this repository. H3 is far over it and will be sliced in its own document.

## Log

- **L1 (2026-12-28), the original request, verbatim:** "chat quiero que planeemos lo siguiente que vendra de dromos y yo creo que este sera un cambio exageradamente grande y quizas el que mas importe de ahora en adelante aunque igual primero debemso hacer una investigacion previa para ver si si es viable y demas. Me refiero a hacer nuestro propio backend y api alojada por nosotros con nuestra base de datos y demas, para dejar de guardar algunos datos en notas y ya guardarlas en nuestra base de datos, convinar nuestras otras aplicaciones con esta y sobretodo dejar de depender de habitica, realmente se puede decir que la idea es que hagamos como algo parecido a habitica, pero ya totalmente nuestro, no se si me doy a entender, si puedes hacerme preguntas hazlas las mas que quieras y te mando tambien el repositorio de habitica para que lo tengas en cuenta https://github.com/habitrpg/habitica"
- **L2 (2026-12-28), answers.** Users: "Solo yo". Clients: "creo que seria principalmente solo el plugin, pero igual la api la tenemos que dejar asi como la de habitica con el usuario y una secret key para que programas como kairos la puedan utilizar tambien". Hosting: "ayudame a ver cual podria ser mejor, tengo a disposicion vercel, render, u otros gratuitos que no sean oracle". Applications: "Kairos, Cheshbon, Esdras".
- **L3 (2026-12-28):** "dale inicia la investigacion porfavor". Verdict of the research: viable, in slices. The server is the cheap part; the cost is the task interface in the plugin, an own gold economy and a coordinated cutover, because gold is one account shared by Dromos, Kairos and Esdras.
  - Licences: Habitica's code is GPL v3 and its assets CC-BY-NC-SA 3.0; Dromos is MIT. Ideas only, nothing copied.
  - Hosting, read on the official pages on 2026-12-28: Render's free Postgres expires 30 days after creation, so Render is out. Vercel Hobby allows 1M invocations a month, one cron run a day, personal use only. Neon Free gives 1 GB per project and scales to zero after 5 minutes. Cloudflare Workers with D1 is the fallback. Not measured anywhere: real cold start and latency from Colombia.
- **L4 (2026-12-28):** "vamos a realizar la planeacion completa de una vez, ve diciendole al claude llamado esdras para que el tambien sepa lo que estamos haciendo las investigaciones y demas, pero si la planeacion me parece que la debemos hacer toda completa teniendo todo completamente claro, y podemos de igual manera ir trabajando en dromos en la rama develop, al igual que kairos y cheshbon asi que no hay ningun problema con el cambio que se haga en un dia". Esdras answered about the vault: keep `habitica_id` as an opaque id, never rewrite the existing ledger notes, export new rows to `YYYY-MM.server.md`, keep gold a positive integer and the 8 purse rows.
- **L5 (2026-12-28), answers.** Gold: "Economía nueva desde cero". Punishment: "Sin vida: el exceso cuesta oro". Reminders: "luego podriamos ver esta parte". Stack: "esto me gustaria que lo hablaramos, para ver en que nos quedaria mejor el backend".
- **L6 (2026-12-28):** "para mi lo que mas pesa es que sea un backend que sirva al principio y tenga toda la posibilidad de crecer en un futuro de manera sostenible y casi que sin limite, tmabien que sea compatible con las nuevas tendencias como poder hacer un mcp, etc". Checked in the SDK documentation: the official MCP TypeScript SDK has a Hono integration with a stateless Streamable HTTP transport, which fits serverless.
- **L7 (2026-12-29):** "Start the plan", then "el plan me parece bien y el stack". The plan approved is the one summarised in the specs above. Read as confirmed with it, and told to the user: campaign tasks stay in the README, M12 ships from `main` while M14 advances on `develop`.
- **L8 (2026-12-29), answers.** Yesterday's daily: "Sí, hasta el final de hoy (Recommended)". Key in `kairos-day`: "No, queda en la bolsa (Recommended)". Repository: "dromos-api, privado (Recommended)". Hosting probe: "Vos iniciás sesión, yo despliego (Recommended)".
- **L9 (2026-12-29), the gold simulation and its answers.** Over the vault's ledger, 2026-11-01 to 2026-12-28 (58 days): 232 net completions, 4.0 a day; 196 are easy to-dos, 27 easy dailies, 4 trivial, 2 medium and 3 hard to-dos; one net streak bonus. It is uneven: 2026-12-28 alone holds 76 completions, a third of all, and 17 days have none. The level-ups computed from the ledger fall on 11-09, 11-24, 12-11 and 12-28; the last three are the dates on which `Purse.md` first shows the bonus of levels 3, 4 and 5 (the purse starts on 11-11).
  - Three scales, with the level bonus: austere (to-do 1/1/2/3, daily 1/1/1/2, streak 3) 383 gold, 6.6 a day; "como hoy" (S12) 589 gold, 10.2 a day; generous (to-do 2/3/5/8, daily 1/2/3/4, streak 10) 834 gold, 14.4 a day.
  - Reference: Habitica today pays `ceil(delta * priority * crit * perBonus)` per completion, plus at least 1 for a task with a streak (`website/common/script/ops/scoreTask.js`, read on 2026-12-29). That is an estimated 6.4 to 10.4 gold a day here, not a measured figure: the account was not read.
  - `Purse.md` shows 270 gold of level bonuses paid against the 120 that were due for levels 3 to 5: the bonus paid by more than one device.
  - Answers. Scale: "Como hoy (Recommended)". Starting balance: "Con el saldo de Habitica (Recommended)".
- **L10 (2026-12-29), what Kairos does with Habitica today** (read-only map of `~/Nick/kairos`, paths under `domain/src/main/kotlin/com/nickgv/kairos/domain`):
  - Four score rules (`model/ScoreRule.kt`), alias `kairos_rule_<id>`, sent with no difficulty: `UNDER_LIMIT` (a "+" habit per application), `OVERSHOOT` (a "−" habit per application), `CLEAN_DAY` (a daily) and `FOCUS_BLOCK` (Dromos's daily tagged `skill/centinela`). The first three are evaluated only for finished days, once per rule and day, by the day-close worker (every 6 hours and at start), and never re-evaluated (`usecase/EvaluateDay.kt`, `usecase/CloseScoringDays.kt`).
  - Overshoot fires when the paid extra minutes of an application exceed a threshold that defaults to 0: today, any paid extra time triggers it.
  - Purchases: extra minutes per application, mode exemptions, and a self-lock change (20 gold, 8 after waiting). Seeded prices 2 to 25, times 1.2 and 1.4 for the second and later purchases of the day, editable by the user. Each offer is three Habitica rewards, one per price tier. A purchase is a direct `score/up` with no idempotency key, reconciled afterwards by the balance.
  - Outbox keys: `score:<alias>:<yyyy-MM-dd>:<up|down>`, unique. Found by reading, not reproduced: a process death after Habitica accepts and before the entry is marked sent would resend it.
  - The day is midnight in a hardcoded `America/Bogota`. `Kairos/<yyyy-MM-dd>.md` (`type: kairos-day`) already carries `gold_spent` and `gold_earned`; the second is an estimate today.
- **L11 (2026-12-29):** `develop` created from `main` at `3a419f6`; worktree `../dromos-worktrees/m14` on `feat/m14-h0-design`, so the main checkout stays on `main` for M13 and M12. This document opened with 14 tasks.
- **L12 (2026-12-29), T0.6, the branch check.** `release.yml` now checks out the full history and stops unless the tagged commit is an ancestor of the remote `main` (`git merge-base --is-ancestor HEAD FETCH_HEAD` after `git fetch --no-tags origin main`). No Vitest RED is possible for a workflow step, so the step's script was extracted from the YAML and run in a throwaway repository: an annotated tag on a develop-only commit exits 1 with "Tag 2.0.0-dev points to a commit that is not on main. Nothing was published."; a tag on the tip of `main` exits 0; an annotated tag on a release commit merged with `--no-ff` (the shape of 0.37.0) exits 0; a tag on a release commit that is not on `main` exits 1, and exits 0 once `main` receives it. `CLAUDE.md` (Releases) says so. Risk: item 5 (release workflow). The check lives on this branch only. GitHub runs the workflow of the tagged commit, so `develop` is protected only after this branch is merged into it, and `main` keeps today's workflow until `develop` is merged at the cutover.
- **L13 (2026-12-29), what BRAT reads.** BRAT's developer guide (`BRAT-DEVELOPER-GUIDE.md` in TfTHacker/obsidian42-brat, read on 2026-12-29 through a summarising fetch, so the wording may not be verbatim): "Since v1.1.0, BRAT primarily works with GitHub releases", the `manifest.json` comes from the release assets, and a `manifest-beta.json` in the repository root is ignored. Pre-releases are considered; draft releases are not mentioned. So a commit on `develop` with no release cannot reach a device through BRAT. Not stated there in so many words: that a bare branch can never be installed.
- **L14 (2026-12-29), independent verifier on `391930f` (Risk item 5).** Verdict for S24: no blockers in the commit; partially met until the branch is merged into `develop`. Its probes: a failed fetch, a remote without `main`, a shallow clone and an unrelated history all stop the job; the legitimate flow (annotated tag on a release commit merged with `--no-ff`) passes; nothing else in the workflow changed.
  - It found one hole, reproduced here: with a remote tag named `main`, `git fetch origin main` resolved to the tag and a develop-only tag exited 0. Fixed by fetching `refs/heads/main`; the five cases of L12 were rerun with a remote tag named `main` present and all pass.
  - Not verified, by it or here: a real GitHub Actions run, and that `HEAD` is the tagged commit after `actions/checkout`. The action's `ref` input "defaults to the reference or SHA for that event" and `fetch-depth: 0` fetches "all history for all branches and tags" (its README and `action.yml`, read on 2026-12-29); `HEAD` is also the commit the job builds and publishes, which is the one that must be on `main`. The first release cut with this workflow confirms it.
  - Its other note: the check lives in the file being tagged, so a later edit could remove it. A GitHub tag ruleset would not depend on the file; that is a repository setting, the user's to decide.
- **L15 (2026-12-29).** Asked "¿Fusiono esta rama en `develop` (local, sin subir), y hago lo mismo con las próximas ramas de M14 cuando estén verificadas?", the user answered: "si dale porfavor, tambien verifica que los commits sean de NickGV". Standing rule for M14 from now on: a verified M14 branch is merged into the local `develop` with `--no-ff` without asking again; never pushed, and never into `main`, without the user's go-ahead. Checked before merging: the five commits of this branch have NickGV as author and committer, the same name and email as the last commit on `main`, and no attribution lines.

