# perf-improvements

**Objective:** make Dromos as fast as the device reports allow (part 1 of the plan accepted on 2026-12-17), measured again with **Show performance report** after each release.

**Branches:**
- S2 to S7: `feat/perf`.
- S1: `feat/ledger-per-device`, in the worktree `../dromos-worktrees/ledger-per-device`. It is released only after Esdras updates ADR-015 and the `dromos-briefing` skill in the vault.

**Delivery:** ask-on-risk.

**Runner:** Vitest (`npm test`), plus `npm run lint` and `npm run build`.

## Specs

Source: the plan in L1, accepted in L2. The quoted lines are the plan's own words, in Spanish.

### S1, ledger safe across devices

Plan: "cada dispositivo escribe su propia nota del mes y Dromos las une al leer"; "Un comando repara las 83 líneas rotas de hoy".

- **Where a device writes.** Each device appends only to `Dromos/Ledger/YYYY-MM.<device>.md`.
- **Device name.**
  - It is generated once, on the first ledger write. Its form is `<desktop|phone|tablet>-<4 lowercase base36 chars>`.
  - It is kept in the device store (`DeviceStore`, Obsidian's local storage) and never in `data.json`, because Sync shares `data.json` between devices.
- **Reading.**
  - The ledger reads every note of the folder named `YYYY-MM.md` or `YYYY-MM.<device>.md`, in name order.
  - Repeats count once through `uniqueRows`, which stays unchanged.
  - The old shared `YYYY-MM.md` notes are still read and never written again.
- **Repair.** A new command, **Repair the ledger** (id `repair-ledger`):
  - It lists, per note, each unreadable line where every fragment has a readable twin (L10, L11):
    - A fragment is the cells from a Habitica id up to the next id or the end of the line.
    - Its twin is a readable row with the same id, dated on the first `YYYY-MM-DD` the line contains, whose `kind`, `skill` (empty when none) and `xp` appear among the fragment's cells, and whose `source` appears followed by its `n` (L11).
    - A fragment without a source cell has no twin.
  - It shows the count in a confirmation modal.
  - Only on confirm, it removes those lines, re-checked inside the write.
  - Every other unreadable line stays, and the modal reports it.
  - It never touches a readable row.
- **Docs and hand-off.**
  - The ledger section of `docs/frontmatter.md` is updated.
  - The hand-off for Esdras holds the ADR-015 amendment text and the `dromos-briefing` change: read `Dromos/Ledger/YYYY-MM*.md` instead of `YYYY-MM.md`.
- **Risk:** item 1 (persisted format; the repair changes stored data) and item 3 (Esdras consumes the ledger). It gets an independent verifier.

### S2, Habitica lists shared within a sync

Plan: "Cada lista (dailies, to-dos y completados) se pide una sola vez por sincronización y se comparte entre las tres sincronizaciones que corren al abrir".

- **Reuse.** A `GET` of the same path is answered from the first one:
  - while that request is still in flight;
  - for 5 s after it answered with a 2xx.
- **What is never reused.** A failed answer is never reused, and neither is any `POST`, `PUT` or `DELETE`. Any write empties what is kept.
- **Expected count.** An open drops from 11 requests to 6: `tags`, `dailys`, `todos`, `completedTodos` and 2 lookups. S3 removes the lookups.
- **Risk:** item 4 (async ordering of concurrent callers). It gets an independent verifier.

### S3, deleted to-dos remembered and a hold on 429

Plan: "Dromos recuerda los to-dos que Habitica borró y ya se confirmaron contra el ledger, así no los vuelve a pedir en cada apertura (los dos 404)"; "Si Habitica responde 429, espera lo que indica `Retry-After` antes de reintentar".

- **Deleted to-dos.**
  - A to-do id that `GET /tasks/:id` answered with 404 is kept in the device store (key `habitica.gone`, at most 500 ids, oldest dropped first).
  - It is answered `deleted` without a request from then on, and then settled against the ledger as today (ADR-021).
- **Hold on 429.**
  - After a 429, no Habitica request is sent until `Retry-After` has passed, or 60 s when the header is absent.
  - Each request in that window fails at once as `RateLimited`, with the seconds left.

### S4, one read on open

Plan: "Hoy el inicio carga dos veces el personaje, el avatar, la semana y los títulos".

- After the sync settles, the home reads the character and the avatar again only when the game sync wrote to the vault: rows appended, or `Character.md` or the skills rewritten.
- The week and the titles are read once per refresh.
- Assumption: SyncGame can tell whether it wrote; if it cannot, it gains a field that says so.

### S5, lighter React

Plan: "`memo` en el paisaje y en el puesto. El traductor deja de crearse de nuevo en cada render. `useMemo` en los presenters. El reloj se pausa mientras la vista no se ve".

- `createTranslator(language)` returns the same function for the same language.
- The heavy organisms render again only when their props change: the landscape and the stall, plus any other whose props are stable.
- The 30 s clock tick stops while the Dromos view is not visible, and catches up at once when it shows again.

### S6, paintings sized to the screen

Plan: "Un script en `tools/art` genera versiones de cada pintura de 1080, 1920 y 2560 px de ancho"; "Dromos elige la versión según el ancho de la pantalla y su densidad de píxeles"; "Solo carga la pintura del tema y la hora actuales".

- To be explored first (T4).
- The variants are written into the vault's `Dromos/Arte`, as accepted in L2.

### S7, measured

Plan targets:
- "Ningún frame de más de 100 ms al abrir en el teléfono."
- "Sincronización de menos de 1 s en el celular."
- "5 pedidos o menos por apertura."
- "Las pinturas ocupan al menos 5 veces menos memoria en el teléfono."

Each release goes out only with the user's OK for the tag. The user then runs the report again on the phone and the tablet.

### S8, a report that tells what to fix

Proposal accepted in L16 (Spanish, verbatim): "que diga qué pintura usa cada escena y decodifique solo esas"; "que separe cada frame lento entre JavaScript y dibujo"; "que avise si Obsidian todavía estaba arrancando".

- **Paintings shown.**
  - While Dromos runs, each scene that paints a painting records:
    - the scene;
    - the theme;
    - the file name it chose;
    - its box, in CSS pixels, with the pixel ratio;
    - the width the box needs, from `pixelsNeeded`.
  - The Art section lists one line per scene and theme painted since the plugin loaded: the file, the box, the width needed, and the decode of that file (size, decoded MB, decode ms). It ends with the total of those.
  - It decodes no other scene painting and no variant that was not shown.
  - Walker, portrait and object images are not decoded; the section only counts them.
  - The line "The screen needs N px of width (viewport width × pixel ratio)" goes away.
  - Without a painted scene since the plugin loaded, the section says to open Dromos first.
- **Slow frames attributed.**
  - In the existing window of the first seconds after the view opens, Dromos also observes long animation frames (`PerformanceObserver`, type `long-animation-frame`) where the WebView supports them.
  - For each frame over 50 ms in that window, slowest first, up to 10, the report gives:
    - the frame's duration;
    - its script time, split by origin: Dromos, Obsidian, or another plugin (another plugin is never named);
    - its style and layout time;
    - the rest of the frame.
  - A slow frame with no long animation frame over it reads "not blocked on the main thread (paint, decode or GPU)".
  - Without support, the report says the WebView does not support long animation frames.
  - No script URL, file path or plugin name other than Dromos reaches the report.
- **Startup flagged.**
  - Each view open records how long Obsidian's window had been running (seconds) and whether the workspace layout was ready.
  - The open line shows both. When the layout was not ready, it adds "Obsidian was still starting".
- Unchanged: the report sends no Habitica request, writes nothing, and never holds the token, the user ID, or note titles and paths.
- **Risk:** none. The change is diagnostics only, and nothing persisted changes.

### S9, the game's Habitica read starts with the lists

Proposal accepted in L16 (Spanish, verbatim): "En la misma versión saco el pedido de etiquetas junto con las listas."

- SyncGame starts `fetchObservations` as soon as `Character.md` is found, while it reads the rest of the vault, instead of after those reads.
- Without `Character.md`, it still sends nothing.
- When a vault read fails, the status is still `error`. The request already started is dropped, with no unhandled rejection.
- Inside `fetchObservations`, the order stays `tags`, then the lists, one after another, so a 401 or 429 stops the rest.
- **Risk:** item 4 (async ordering: a request now runs while the vault is read). Independent verifier at the feature's end.

### S10, a lighter open

From L21 and L22, within part 1 as accepted in L2 ("mejorar lo mas posible todo el tema del rendimiento"). Rewritten in L23.

- **The letter's Markdown, kept out of the open.**
  - Dromos asks Obsidian's `MarkdownRenderer` for the briefing letter at the first unroll, or once the view has been open 3 s and the browser is idle, whichever comes first. Idle means `requestIdleCallback` of the view's window, with a timeout, falling back to a timer where it is absent.
  - Once rendered, the letter stays rendered while the view lives; later folds and unrolls render nothing again.
  - What a reader sees on unrolling is unchanged.
- **Not changed in this round:**
  - the home's reads on open, which keep today's order and their loading state (the 100 ms wait was dropped in L23);
  - the forced layout of `measureBox`;
  - the four always-on SVG animations.
- **Risk:** none. Only when the letter renders changes, and nothing persisted or shared changes.

### S11, attribution that finds Dromos

- **Script origin.**
  - **Dromos:** a script whose `sourceURL` contains `plugin:dromos` or `/plugins/dromos/` anywhere, case-insensitive.
  - **Another plugin:** one that contains `plugin:<id>` or `/plugins/<id>/` with another id, never named.
  - **Unnamed:** an empty `sourceURL`.
  - **Obsidian:** any other.
  - The report's split has four parts: Dromos, Obsidian, other plugins, unnamed.
- **Dromos's own work, measured directly**, in the window of the first seconds after opening:
  - the home's first render, from the start of its first render to the end of its layout effects;
  - each Markdown render Dromos asks Obsidian for.
  - Each slow frame line adds the Dromos work that overlaps it. The open lists each measure with its start and duration.
- **What blocked the frame.**
  - Each attributed slow frame shows the long animation frame's own blocked time, split into script, style and layout, and the rest of that blocked time.
  - It also shows the time of the gap that was not blocked.
- Unchanged: no URL, path or other plugin name in the report, and S8's privacy.
- **Risk:** none (diagnostics).

## Tasks

| ID | Specs | Task | Route | Status | Commit |
|---|---|---|---|---|---|
| T1 | S2, S3 | Habitica: shared lists, remembered deleted to-dos, 429 hold | delegated, writer A (parallel with T2 and T3) | done; verifier PASS; probes pinned | 14b9891, 317c47d |
| T2 | S4, S5 | UI: one read on open, stable translator, memo, clock pause | delegated, writer B (parallel with T1 and T3) | done | 3262b26 |
| T3 | S1 | Ledger per device and the repair command, in the worktree | delegated, writer C (parallel with T1 and T2) | done on `feat/ledger-per-device`; verifier blocker resolved on recheck | d0a1c00, 8707a9d, 2f6c23f |
| T4 | S6 | Explore how the paintings are loaded, then the variants script and the picker | delegated, writer D (context backstop: the parent session is long) | done; variants written to the vault | 529ee7a |
| T5 | S7 | Release `feat/perf` with the user's OK; the user reruns the reports | inline | closed by the user (L27): requests met; memory 3.7x on the phone; sync bound by Habitica; Dromos's own open work 64 ms, the rest is Obsidian's startup | 0d3e7e1, 2cf130c (tag 0.34.0), e7ac5d1 |
| T6 | S1, S7 | Hand-off to Esdras, then merge and release the ledger | inline, waits on Esdras | released 0.37.0 (L32); device updates, Repair the ledger and the manual fixes pending | a6316ca, 9648d1e (tag 0.37.0), a4250ba |
| T7 | S8 | Report: the paintings shown, slow frames attributed, startup flagged | delegated, writer E (context backstop: the parent session is long) | released 0.35.0; to be confirmed on a device | 867e8a2 |
| T8 | S9 | SyncGame starts the Habitica read while it reads the vault | inline | done; verifier PASS; probes pinned | b06b626, e11cbe9 |
| T9 | S10 | Letter Markdown at the first unroll or when idle after 3 s | delegated, writer F (context backstop), together with T10 | done | 01f48cf |
| T10 | S11 | Attribution: origin by contains, Dromos measures, blocked against not blocked | delegated, writer F, together with T9 | done | 01f48cf |

Route evidence: T1, T2 and T3 are independent units with disjoint edit surfaces, each over 100 changed lines, launched together. `createDromos.ts` is owned by T1 in the main tree and by T3 in the worktree; git merges the two. T2 does not touch it. `CHANGELOG.md` and `README.md` are edited by the parent at the end.

## Log

- **L1 (2026-12-17)**, the user: "dale, entonces prepara el plan para seguir para mejorar lo mas posible todo el tema del rendimiento y me gustaria que junto con esdras definamos la version 1 para asi poder crear las tareas en la campain y poner finalizar la campain hasta la v1, eso estaria genial".
  - The plan's part 1 had six steps: ledger per device, Habitica from 11 to 4 or 5 requests, paintings sized to the screen, one read on open, lighter React, and an optional ledger cache and vault index.
  - It asked the user for two OKs: the ledger per device, and writing painting variants into `Dromos/Arte`.
- **L2 (2026-12-17)**, the user: "listo perfecto arranquemos entonces con la parte 1". This accepts the plan and both OKs.
- **L3.** Evidence for S1: Esdras's `dromos-briefing` skill reads `Dromos/Ledger/YYYY-MM.md`, so S1 waits on Esdras before release. ADR-015 (vault, `03-Tech-Decisions.md`) defines the ledger.
- **L4 (2026-12-17)**, T4 exploration (read-only, while T1-T3 run).
  - **How a painting reaches the screen.**
    - A scene painting is a CSS `background-image: var(--dromos-art-light|dark)` with `background-size: cover` (styles.css:692, 695, 699, 4201, 4205).
    - The light rule overrides the dark one, so the CSS requests one painting per scene.
    - Walker, portrait, lamp and object paintings are image URLs from `walkerArtFrom`.
    - `artFileFinder` matches `<name>.<ext>` exactly, so a variant file such as `landscape-light.w1080.webp` is ignored by today's finder. That makes variants backward compatible.
  - **Consequence for S6.** "viewport × pixel ratio" undercounts the width a painting needs.
    - With `cover`, the painting scales to `max(boxWidth, boxHeight × aspect)`.
    - Example: a 3712×1160 landscape in a 384×200 box needs about 640 CSS px, which is 1800 device px at 2.81×.
    - The picker must measure the rendered box.
    - The "5 times less memory" target may land nearer 4× on the phone; to be measured.
  - **Tools.** PIL 12.1.1 and `cwebp` are available for the variants script.
- **L5 (2026-12-17)**, T1 done by writer A (`14b9891`).
  - **Design.**
    - `HabiticaClient` shares a `GET` of the same path while it is in flight and for 5 s after a 2xx.
    - Each caller gets a `structuredClone`.
    - Writes empty the cache when they start and when they end.
    - A credentials change also empties it. This is outside the spec, and was driven by the existing test "reads the credentials on every request".
    - The 429 hold blocks every method.
    - `habitica.gone` is kept in `HabiticaTaskStatusSource` with the device store.
  - **RED.** Client: 7 of 15 tests failing. Status source: 5 of 8 failing.
  - **GREEN.** `npm test`: 203 files, 2818 passed. Lint: 0 errors. Build: ok. Parent spot check: `test/adapters/habitica`, 188 passed.
  - **Docs.** The parent updated the README network section and added the CHANGELOG `[Unreleased]` entry.
  - **Open question from the writer.** The cache compares the credentials in memory; they are never logged.
- **L6 (2026-12-17)**, the independent verifier on T1 returned S2 PASS and S3 PASS, with no blockers.
  - It ran `test/adapters/habitica` and `SyncCampaigns`: 229 passed. 17 probes passed.
  - Accepted concerns, not fixed and outside the spec:
    1. The 429 hold survives a credentials change.
    2. A huge `Retry-After` holds requests until the plugin reloads.
    3. `structuredClone` needs a recent WebView.
  - Its new probes go back to writer A as regression tests. The scratch is `/tmp/verify-perf-t1.Yprk74`; the parent removes it after.
- **L7 (2026-12-17)**, T2 done by writer B (`3262b26`).
  - **What changed.**
    - `GameSnapshot.writes` and `GameState.markWrite()` count each SyncGame run that appended rows, rewrote the projection or saved `Character.md`.
    - `homeRefresh.ts` re-reads the character and the avatar only when that count moved. The week and the titles are read once.
    - `createTranslator` caches one function per language.
    - `clockTick.ts` stops the 30 s tick out of sight, using `watchSight`.
    - `React.memo` on `Scene`, the `Landscape` drawing, `StallArt`, `ShopPanel` and the two portraits.
    - Not memoized: the panels that read `clock.today()` in render.
  - **Behavior change, accepted under S4.** A title Esdras grants during a sync shows on the next refresh.
  - **Testing exception.** The repo has no jsdom. The decisions moved into pure modules, which are tested; the `HomeScreen` wiring is not. The repo harness `tools/art/perf/screens.cjs home` rendered the new home with the 66 paintings without errors: drawn 18.4% CPU, painted 2.7%, painted with loops 6.9%, 1 round, desktop.
  - **Seam check on `feat/perf`.** 206 files, 2854 tests passed. Lint: 0 errors. Build: ok.
- **L8 (2026-12-17)**, T3 done by writer C in the worktree (`d0a1c00`).
  - Rows are ordered by month, then the shared `YYYY-MM.md`, then device notes by name.
  - The repair uses the first date a line contains.
  - Both deviate from the spec wording; the verifier judges them.
  - The parent added the doc rows the writer could not reach: `docs/README.md` and `docs/installation.md`.
  - Worktree suite: 208 files, 2850 tests passed.
- **L9 (2026-12-17)**, T4 goes to a writer: the parent session is long (the context backstop). The parent keeps git and the run on the vault.
- **L10 (2026-12-17)**, the independent verifier on T3 returned S1 PARTIAL, with one blocker.
  - **The blocker.** The repair rule "every id has a readable row on the date" removes 20 real fused lines. Each holds the only record of a `streak` row (a daily, 2026-12-09, 10 xp).
  - The synthetic probes show the same class: a broken `revert` whose `complete` is readable, and a broken row for skill `y` whose readable twin has skill `x`.
  - The modal, the CHANGELOG, the docs and the hand-off all say "only repeats", which is false for those lines.
  - **Correction (one batch).** S1's repair rule now reads as follows. For each Habitica id in a broken line, its fragment is the cells from that id up to the next id or the end of the line. The line is removable only when every fragment has a readable twin: a readable row with the same id, the line's date, and whose `kind`, `skill` (empty when none), `xp` and `source` all appear among the fragment's cells. A fragment without a source cell has no twin.
  - **The batch also includes:**
    - the plan is re-checked inside the write, so a line whose twin is gone by the confirm stays;
    - the hand-off names the stored key `dromos:ledger.device`;
    - the hand-off's glob is narrowed to `YYYY-MM.md` and `YYYY-MM.<device>.md`.
  - **Accepted, not fixed:**
    - a `*.sync-conflict-*` copy is read as a device note (its rows count once);
    - without local storage, the device name lives in memory;
    - the chronicle's order within a day depends on device names;
    - a four-character suffix collision is possible.
  - The verifier judged both deviations sound: the shared note first, and the first date in the line.
- **L11 (2026-12-17)**, T3 correction `8707a9d` (writer C): the fragment-twin rule, and the re-plan inside `vault.process`.
  - **On a read-only copy of the real ledger:** 83 unreadable lines, 37 removable and 46 kept. All 20 fused streak lines are kept.
  - **The recheck, limited to the blocker:** resolved. REVERT, MULTISKILL and STALE TWIN each removed 0 lines. Suite: 209 files, 2881 passed.
  - **A new finding, which earns no second correction:** the twin did not compare `n`.
    - The parent closed it inline with `2f6c23f`. RED: one new test, "keeps a second complete of the same day (n 2)", failed. GREEN: 209 files, 2882 passed. Lint: 0 errors. Build: ok.
    - The verifier saw no removable real line whose `n` differs from its twin, so the count stays 37.
  - **Scratch removed:** `/tmp/verify-ledger-device.JK6JKd`, `/tmp/ledger-real-*` and `/tmp/verify-perf-t1.*`.
  - **Next for S1 (T6):** the user hands `odd/handoff/ledger-per-device-esdras.md` to Esdras, then merge and release.
- **L12 (2026-12-17)**, T4 done (writer D; the parent finished and committed `529ee7a`).
  - **Naming.** Variants are named `<scene>-<theme>.<w>x<h>.<ext>`. `artFileFinder` ignores them, and the size is read from the name.
  - **The picker** is `chooseVariant` plus `growBox`, measured by a `ResizeObserver` hook. It applies the cover math and never downgrades.
  - **The tolerance (parent decision).** The writer showed that a phone's landscape box (about 870×300 at 2.81×) needs about 2700 px, more than the 2560 variant, so the phone would still take the 17 MB original. The parent added `VARIANT_TOLERANCE = 0.85`: a variant at least 85% of the needed width is taken. RED: 2 tests failed. GREEN: 209 files, 2902 passed. Lint: 0 errors. Build: ok.
  - **A fix beyond the spec.** The hidden theme's video poster fetched the other theme's painting. The poster is now set only after the video has been in sight. Headless check: one painting per scene, in every theme and at every hour.
  - **Decoded landscape:** 17.2 MB original; 8.2 MB at 2560, 4.6 MB at 1920, 1.5 MB at 1080.
  - **Docs:** `tools/art/README.md`, `docs/own-art.md` and the CHANGELOG.
  - **Vault write, accepted in L2.**
    - `variants.py --dry-run` listed 40 files.
    - The real run wrote 40 variants into `Dromos/Arte`, 908 KB in all; the folder went from 7.3 MB to 8.1 MB. No `.part` file was left.
    - The originals were untouched; the writer checked this with `cmp` on a scratch copy.
    - `landscape-light.1080x338.webp` was inspected visually.
  - **Risk:** none. The variant naming is additive and optional, and the shapes changed are internal.
  - **Next:** T5, which needs the user's OK to merge `feat/perf` and tag 0.34.0.
- **L13 (2026-12-17)**, user: "si dale porfafvor", which approves merging `feat/perf` and publishing 0.34.0 with the tag.
  - `feat/perf` was merged into main (`0d3e7e1`). The CHANGELOG was dated 0.34.0 (`0679449`), then `npm version minor` (`2cf130c`, tag `0.34.0`), and the release was merged into main (`e7ac5d1`).
  - On the release commit: 209 files and 2902 tests passed; lint had 0 errors and 4 existing warnings; the build was ok.
  - The NickGV account was already active, so main and the tag were pushed directly. The "Release Obsidian plugin" workflow passed and published `main.js`, `manifest.json` and `styles.css`.
  - **Next:** the user updates through BRAT and reruns **Show performance report** on the phone and the tablet, to check the S7 targets. T6 waits on Esdras.
- **L14 (2026-12-17)**, the user pasted two reports on 0.34.0, opened about 10 s apart (phone 17:21:44, tablet 17:21:55).
  - **Phone, against S7:**

    | Target | 0.33.0 | 0.34.0 | Met |
    |---|---|---|---|
    | Open frame over 100 ms | slowest 292 ms, 10 over 50 ms | slowest 200 ms, 9 over 50 ms | no |
    | Requests per open (5 or fewer) | 11 | 6 | expected on the next open |
    | Sync under 1 s | syncCampaigns 2.3 s | syncCampaigns 1242 ms, syncGame 928 ms, syncQuests 598 ms | expected on the next open |
    | Painting memory 5 times less | 17 MB per painting | not measured by the report | no: about 2.1 times by the cover math |

    - The requests were `tags`, `dailys`, `todos`, `completedTodos`, plus 2 `GET /tasks/:id` 404s. This was the first open on 0.34.0, so those ids are only now in `habitica.gone`. `HabiticaTaskStatusSource` reads them first, so the next open should skip both lookups (about 400 ms of sequential requests) and `completedTodos`.
    - Steady sample: slowest frame 133 → 116 ms; long tasks 185 → 163 ms, the longest 63 ms. The 200 ms open frame is not one JS long task, so it is likely rendering (style, layout, paint or image upload). The report cannot tell which.
  - **Tablet:**
    - Open: slowest frame 283 → 317 ms, frames over 50 ms 12 → 8, about 36 → 45 fps. The steady sample was clean (slowest 33 ms, no long tasks).
    - Habitica: 3 requests, then `todos` answered 429, and the hold sent nothing more.
    - Probable cause: the same account was used within one minute by both devices. The plugin loads at 17:21:15 (tablet) and 17:21:23 (phone) were likely 0.33.0 before BRAT's update, at 11 requests each. Not verified.
  - **What the report gets wrong now:**
    - Art decodes every file of `Dromos/Arte`, variants included: 106 images and 494 MB decoded in a row, which is heavy on the 4 GB tablet.
    - It never says which file each scene shows, and its "screen needs" line still uses viewport times pixel ratio.
    - The picker itself is fine. `useSizedPainting` measures in a layout effect, and `sizedPaintingView` names no painting until the box is known, so no original loads first.
  - **Painting memory by the cover math:** the landscape box on the phone needs about 2700 px, which takes the 2560 variant: 8.2 MB instead of 17.2 MB, about 2.1 times less. The tablet's 2400 px also lands on 2560. The 5 times target needs a narrower crop for narrow screens, not only a smaller copy.
  - **Next:** a second open on the phone, alone, to confirm requests and sync. Then a report change: show the file each scene uses and only decode those, and attribute the open's long frames (script against rendering). Then fix what the attribution shows.
- **L15 (2026-12-17)**, the user pasted a second phone report on 0.34.0, taken alone. The plugin loaded at 18:42:16 and the view opened at 18:42:17.
  - **Requests: 4** (`dailys`, `todos`, `completedTodos`, `tags`), with no `GET /tasks/:id`. The `habitica.gone` memory works, and the target of 5 or fewer is met.
  - **Sync:**
    - syncQuests 1067 ms, syncCampaigns 1632 ms, syncGame 2128 ms.
    - Habitica was slower this time: `dailys` took 900 ms and `todos` 858 ms, against about 300 ms in L14.
    - `tags` started last, 2.3 s after the open, while in L14 it went first. Some sync reads `tags` only after other work, so it runs one after another.
    - Under 1 s cannot hold while one Habitica list takes 900 ms. What Dromos controls is how many requests it waits on in a row.
  - **Open: slowest frame 442 ms**, 11 frames over 50 ms, 292 frames in 5 s.
    - This open looks like an Obsidian cold start: the view opened 0.9 s after the plugin loaded.
    - Vault-only reads were slow: loadTitles 1215 ms, loadAvatar.read 1711 ms and loadHome 97 ms. The same reads take 1 to 16 ms in the report's own vault section, so the main thread was busy with Obsidian's startup.
    - Not verified that the app was cold.
  - **Steady sample:** slowest frame 142 ms; 3 long tasks totalling 206 ms, the longest 81 ms.
  - **Next:** unchanged from L14. Change the report so it shows the file each scene uses and decodes only those, and attributes the open's long frames: script, style and layout, or paint, and whether Obsidian was still starting. Then fix what it shows. Also find which sync asks for `tags` late, and start it with the lists.

- **L16 (2026-12-17)**, the user: "dale si", accepting the proposal in the last reply: the report changes (S8) and the tags request alongside the lists (S9).
  - The cause for S9: `HabiticaGameTaskSource.fetchObservations` asks for `tags` first, but SyncGame calls it only after `loadCharacter` and `readVault`. On a cold start those reads took about 1.2 s, so `tags` went out last.
  - Branch `feat/perf-attribution`, from main `bf4b41f`.
- **L17 (2026-12-17)**, T8 done inline (`b06b626`).
  - SyncGame starts `fetchObservations` right after `loadCharacter` finds the note. An empty `catch` handler keeps a failure from going unhandled, and the result is awaited after `readVault`.
  - **RED:** 2 of 95 tests failed (`source.calls` was 0). One was the new "starts the Habitica read while the vault is still being read". The other was the existing vault-failure test, whose expectation changed from 0 calls to 1, as S9 accepts.
  - **GREEN:** 95 of 95 passed, including the new "vault and Habitica both fail, no unhandled rejection".
  - The existing tests "no credentials" and "Character.md missing" still pin 0 calls.
  - CHANGELOG `[Unreleased]`: "The game sync asks Habitica sooner".
  - **Pending:** `docs/habitica.md` still says "About eight reads" for an open, which has been stale since T1 (about 4 now). The parent fixes it after writer E returns, because the writer may touch `docs/`.
- **L18 (2026-12-17)**, the independent verifier on T8 returned S9 PASS, with no blockers.
  - In a scratch copy of `b06b626`: 210 files and 2913 tests passed, its 9 probes included; `tsc` was clean.
  - The baseline `SyncGame.test.ts`, run against the new code, failed only the vault-failure test it was meant to flip.
  - Mutation check: with `observing.catch` removed, Vitest reported unhandled errors, so the handler is pinned.
  - **Accepted concerns:**
    - after a failed vault read, the dropped read can still send up to 4 GETs, and a 429 from it still sets the hold;
    - a synchronous throw from the source now maps to `error` through the vault `catch`; the real source is `async`, so this cannot happen;
    - `clock.today()` is read before the vault reads, which differs only across midnight.
  - The probes were added as `test/application/SyncGame.perfS9.test.ts` (`e11cbe9`). The timers come from `node:timers/promises`, so lint adds no warning.
  - Scratch `/tmp/tmp.zu7KTjolPQ` was removed.
- **L19 (2026-12-17)**, T7 done by writer E; the parent finished and committed it (`867e8a2`).
  - **Recording.** A `PaintingReporter` port, provided through a React context from `DromosView`, takes what `useSizedPainting(view, { scene, night })` reports. The width needed comes from a new `neededWidth`, which `chooseVariant` now also uses.
  - **Decoding.** `planArtDecodes` picks only the shown files to decode. Walker, portrait and object images are only counted.
  - **Slow frames.** `observeLongAnimationFrames` watches the 5 s window. Each rAF gap over 50 ms is matched to the long animation frame that overlaps it most.
  - **Startup.** Each open records `performance.now()` and `workspace.layoutReady`.
  - **Writer gap, fixed by the parent.** The surface named `SceneLayers.tsx` under `organisms/` and `molecules/`; the real file is `src/ui/atoms/SceneLayers.tsx`. The parent applied the writer's one-line edit there, so the Library and Shop scenes report too.
  - **Parent change.** Script time without a plugin source is labelled "Obsidian or unnamed", not "Obsidian". Whether Obsidian runs plugin code under `plugin:<id>` is not confirmed on a device, so Dromos's own time could otherwise land in "Obsidian" unseen. README and test updated.
  - **RED/GREEN.** RED was observed for `slowFrames`, `artPlan`, `sceneArtView` and `paintingVariants`. `PerfLog`, `performanceReport` and `longAnimationFrames` were written before their tests ran, so they have no RED.
  - **Seam check:** 213 files, 2970 tests passed; lint 0 errors and the 4 existing warnings; build ok.
  - `docs/habitica.md` now says about four reads per open, shared lists, and remembered deleted to-dos (the item pending from L17).
  - **Risk:** none (diagnostics only). No verifier.
- **L20 (2026-12-17)**, the user: "si", which approves merging `feat/perf-attribution` and publishing 0.35.0.
  - Merge, the dated changelog, `npm version minor` (tag `0.35.0`), and the release merge into main (`ad85660`).
  - On the release commit: 213 files and 2970 tests passed; lint had 0 errors; the build was ok.
  - Main and the tag were pushed with NickGV. The "Release Obsidian plugin" workflow passed and published `main.js`, `manifest.json` and `styles.css`.
  - **Next:** the user runs the report on the phone and the tablet, once on a cold start of Obsidian and once on a warm reopen of Dromos. Then the parent fixes what the attribution shows.
- **L21 (2026-12-17)**, the user pasted four reports on 0.35.0: phone and tablet, each on a cold start and on a warm reopen.

  | | Phone, cold | Phone, warm | Tablet, cold | Tablet, warm |
  |---|---|---|---|---|
  | Startup | running 4 s, layout not ready | 112 s, ready | 4 s, not ready | 156 s, ready |
  | Slowest open frame | 183 ms | 233 ms (213 ms script) | 1366 ms (5 ms script) | 233 ms (201 ms script) |
  | Frames over 50 ms | 8 | 9 | 14 | 5 |
  | Requests | 4 | 4 | 4 | 4 |
  | syncGame | 1327 ms | 1361 ms | 1458 ms | about 1.2 s |
  | Painting decoded | landscape 1920 variant, 4.6 MB | same | landscape 2560 variant, 8.2 MB | same |

  - **S9 works:** `tags` now goes out with `dailys` (51.817 against 51.821 on the phone).
  - **Sync:** each Habitica list took 740–990 ms on these networks, so a sync cannot go under 1 s. syncGame is about one round trip plus vault work.
  - **Memory, S7:**
    - phone: 17.2 → 4.6 MB, 3.7 times less (box 690 × 220 at 2.81×, needs 1977 px);
    - tablet: 17.2 → 8.2 MB, 2.1 times less (1200 × 320 at 2×).
    - The home paints only the landscape.
  - **Cold start:** loadHome took 1992 ms on the tablet against about 18 ms warm. Vault reads wait for Obsidian's startup; that is not Dromos's work.
  - **The report's attribution is not good enough yet.**
    - Dromos script time reads 0 ms in every frame, while a warm open has a frame of about 210 ms that is all script. That is almost surely Dromos mounting the home, or the Markdown it asks Obsidian to render.
    - Cause: `PLUGIN_SOURCE` is `/^plugin:(.+)$/`, anchored at the start, and the WebView's `sourceURL` for plugin code is evidently not `plugin:dromos`. It may be prefixed, or empty for eval'd code.
    - "rest" is the rAF gap minus script and style/layout (`slowFrames.ts:108`). It mixes main-thread work that no script entry names (scripts under 5 ms are not listed) with time the main thread was not blocked at all, because the matched long animation frame's own duration is not shown.
  - **Next (within part 1, already authorized):**
    - Profile the home locally with `tools/art/perf/screens.cjs`, a phone viewport at 2.81× and CPU throttling, in a Chrome trace.
    - Name the 200 ms script frame and the script-less 80–180 ms frames.
    - Fix those. Correct the two report flaws in the same release.

- **L22 (2026-12-17)**, a local profile by a read-only explorer: the `screens.cjs` harness, a non-minified bundle, Chrome 159 headless, 384 × 853 at 2.8125×, CPU throttled 4× and 6×.

  | | Local, 4× | Local, 6× | Device |
  |---|---|---|---|
  | First long frame | 118–123 ms | 153–158 ms | 210–233 ms |
  | Following frames | 62–67 ms | 86–100 ms | 80–180 ms |
  | Steady frames | 16.7 ms | 16.7 ms | 4 hitches in 5 s |

  - **First frame:** 60–65% is the forced layout of `getBoundingClientRect`.
    - Chain: `measureBox`, from `watchBox`, from the layout effect of `useSizedPainting` (`src/ui/atoms/paintingBox.ts`).
    - At 6×: style 22 ms and a first layout of 67 ms. `HomeScreen` takes about 15 ms and react-dom about 50 ms.
  - **Next frames:** a passive-effects task of 27 ms, where `MarkdownBlock` would call `MarkdownRenderer`, which the harness fakes. Then a layout of 42 ms when `loadHome` resolves and the page grows from 853 to 1234 px, plus 14–17 ms of SVG text shaping.
  - **MarkdownRenderer** runs even while the letter is folded: `briefingView.ts:92` builds the markdown, and CSS only collapses it.
  - **Steady frames:** 4 infinite SVG animations (`styles.css` 952, 972, 974, 1221) keep a 60 Hz draw loop running. On the main thread that costs about 1 ms a frame. GPU and raster could not be measured headless.
  - **Decision:** S10 and S11, written together by one writer because both touch the open's code path.
  - Branch `feat/lighter-open`, from main `307fb4a`.
- **L23 (2026-12-17)**, writer F returned T9 and T10 uncommitted.
  - Checks: 216 files, 3014 tests passed; lint 0 errors and the 4 known warnings; build ok.
  - **T9's first frame with content (parent decision: dropped).** In the harness at 6×, the content showed about 40 ms earlier and the total blocked time fell 10–45 ms. But the longest frame grew from about 160 ms to 204–232 ms, because it now held the whole home. That works against S7's "Ningún frame de más de 100 ms al abrir en el teléfono". It also left the leaf empty for up to 100 ms on every open, cold starts included.
  - **The letter (parent decision: kept, with a change).** Rendering only at the first unroll could make the letter's height jump during the `grid-template-rows` 0fr to 1fr transition (`styles.css` about 2894–2900), because the Markdown fills in after the unroll starts. It is now rendered when idle after 3 s, or at the first unroll if that comes sooner, so it is usually ready before the tap and still out of the open's frames.
  - S10 was rewritten to match, and T9 was reopened for that correction. T10 stays as written.
- **L24 (2026-12-17)**, T9 and T10 done (`01f48cf`, one commit, because `HomeScreen.tsx` holds hunks of both).
  - **T9:**
    - `letterText.ts`: `scheduleLetterText` waits 3 s, then `requestIdleCallback` with a 2 s timeout, falling back to `setTimeout`, and can be cancelled.
    - `HomeScreen` sets `letterTextShown` at the first unroll.
    - `openReads` was removed. The reads and `onOpen` are back to HEAD.
  - **T10:**
    - `scriptOrigin` finds `plugin:<id>` or `/plugins/<id>/` anywhere in the URL and sorts it into four buckets.
    - `dromosWork` records the home's first render (the `FirstRenderTiming` wrappers in `DromosView`) and each Markdown render (wrapped in `createDromos`).
    - Each slow frame shows blocked and not-blocked time.
  - **RED:** `letterText.test.ts` did not load (the module was missing). Earlier, 29 of 174 failed across 9 files for T10.
  - **GREEN:** 215 files and 3013 tests passed; lint 0 errors and 4 known warnings; build ok.
  - **Risk:** none for both (S10 rewritten in L23), so no verifier.
  - Scratch `/tmp/dromos-perf-erggjd` is kept until the device rerun, then removed.
- **L25 (2026-12-17)**, the user: "si dale  porfavor y dame un resumen de lo realizado".
  - `feat/lighter-open` was merged, the changelog dated, `npm version minor` run (tag `0.36.0`), and the release merged into main (`feec660`).
  - On the release commit: 215 files and 3013 tests passed; lint had 0 errors; the build was ok.
  - Main and the tag were pushed with NickGV. The release workflow passed and published `main.js`, `manifest.json` and `styles.css`.
  - **Next:** the user runs the report on the phone and the tablet, on a cold start and on a warm reopen.
  - **Open:** T6, the ledger, waits on Esdras. Then part 2, v1 with Esdras.
- **L26 (2026-12-17)**, the user: "si esta bien, te mando los resultados del 0.36" (part 2 starts in parallel). One phone report on 0.36.0, a cold start (running 4 s, layout not ready).
  - **Dromos's own work, measured directly:**
    - the home's first render started 26 ms after opening and took 64 ms, including the forced layout of `measureBox`;
    - the letter's Markdown rendered at 3125 ms and took 30 ms, outside the open's burst, so S10 works.
  - **Slowest frames:** 467, 366 and 275 ms, almost all "rest" of blocked time: neither script over 5 ms nor style and layout, while Obsidian was still starting. LoAF still names no Dromos script; 34 ms read "unnamed". Only the direct measures find Dromos.
  - **Sync:** 1.6–2.0 s. Habitica answered in 1.3–2.0 s this time.
  - **Steady:** 3 frames over 50 ms, the slowest 108 ms, no long tasks.
  - **Reading:** on this cold start, Dromos's own share of the open (64 ms) is under the 100 ms target, and the long frames are Obsidian's startup.
  - **Pending:** one warm-reopen report, phone and tablet, to close S7's frame target.
  - Part 2: the brief for Esdras is `odd/handoff/v1-brief-esdras.md`.
- **L27 (2026-12-17)**, the user: "demos la parte una por terminada, esdras esta activo asi que tu mismo le puedes preguntar y realizar las preguntas".
  - Part 1 is closed. T5 is closed on the targets as measured; the warm-reopen report was not taken.
  - T6, the ledger release, stays open. It now goes through Esdras directly: the parent messages the local `esdras` session with both hand-offs.
  - Scratch `/tmp/dromos-perf-erggjd` was removed.
- **L28 (2026-12-17)**, Esdras answered the v1 brief and the ledger hand-off.
  - Esdras's points were checked in the repository; all hold.
  - The consolidated proposal was appended to `odd/handoff/v1-brief-esdras.md`, and it waits for Nick's OK.
  - The ledger contract change (ADR-023, `dromos-briefing`, `weekly-review`) waits for Nick's OK in Esdras's own session.
- **L29 (2026-12-17)**, Nick approved M13 as consolidated ("si").
  - Esdras was asked to write it into the vault: `02-Phases.md`, phase `m13` and its six tasks in the project README, the hub `active` with `priority: medium`.
  - The ledger contract change still waits for Nick's OK in Esdras's own session.
- **L30 (2026-12-17)**, Esdras applied the ledger contract with Nick's OK in its own session.
  - What Esdras wrote:
    - ADR-023 "Ledger por dispositivo", accepted;
    - ADR-015 marked "accepted (enmendado por ADR-023)", with a dated note fixing its key;
    - `dromos-briefing` 1.7, with "Cómo leer el ledger";
    - `weekly-review` 2.8.
  - The skill's naming rule matches `NOTE_NAME` in `ledgerNote.ts`: `YYYY-MM.md` or `YYYY-MM.<id>.md`, and conflict copies are not read.
  - The worktree directory had disappeared, though the branch was intact at `2f6c23f`. It was pruned and recreated at the same path.
  - Main was merged into `feat/ledger-per-device` (`bc12c6e`):
    - conflicts: the `createDromos.ts` imports (union of both sides) and the CHANGELOG (Unreleased above 0.36.0);
    - checks: 222 files and 3101 tests passed; lint had 0 errors; build ok.
  - M13 still waits for Nick's OK in Esdras's session.
  - **Next:** Nick's OK to merge and release 0.37.0.
- **L31 (2026-12-23)**, in Esdras's session. Nick: "si dale empiezala porfavor", answering whether to start M13 task 1, "Publicar el ledger por dispositivo y reparar el ledger".
  - `feat/ledger-per-device` merged into `main` (`a6316ca`), with no conflicts.
  - Checks on the merge: 222 test files and 3101 tests passed; lint had 0 errors and 4 warnings; build ok.
  - Release 0.37.0 prepared the usual way: `release/0.37.0` holds the changelog (`e21ba13`) and `npm version minor` (`9648d1e`, local tag `0.37.0`), merged back into `main` (`a4250ba`).
  - Nothing is pushed yet. A pushed tag publishes, so pushing `main` and the tag waits on Nick's go-ahead.
  - The vault ledger is worse than on 2026-12-17. Esdras counts 113 of 209 rows in `2026-12.md` that are not 8 cells with a `YYYY-MM-DD` date, against 78 when Esdras counted with the same rule on 2026-12-17. Repair removes only lines whose every fragment has a readable twin, so manual fixes will remain.
  - **Next:** Nick's go-ahead to push. Then BRAT updates every device, Repair the ledger runs once, and the lines it leaves are fixed by hand.
- **L32 (2026-12-23)**, Nick: "si dale, súbela".
  - `main` and the tag `0.37.0` were pushed. The release workflow passed and published 0.37.0, not a draft, with `main.js`, `manifest.json` and `styles.css`.
  - Esdras noted the release under M13 task 1 in the vault's `02-Phases.md`.
  - **Next (Nick):** update every device through BRAT the same day, run **Repair the ledger** once, then fix by hand the lines it leaves.
