# Performance report: measure Dromos on every device

Objective: a command that measures how Dromos behaves on the device it runs on (phone, tablet, laptop, desktop) and shows a report the user can copy. It closes the open questions of the performance audit of 2026-12-16 without DevTools. It measures and reports only, and fixes nothing.
Branch `feat/perf-diagnostics`. Delivery: work-unit commits, `--no-ff` merge into `main`, and a release only with the user's go-ahead, because the phone and the iPad get it through BRAT. Runner: Vitest (`npm test`), then `npm run lint` and `npm run build`.

## Specs

Claude proposed (L2): "¿Querés que agregue al plugin un comando de diagnóstico que solo mida y muestre los tiempos, así lo corrés en tu teléfono y tu iPad sin DevTools, o preferís medir vos con DevTools?" The user accepted (L3): "estaria bien, para tener todos los datos que necesitamos para el diagnostico y asi poder ver como lo mejoramos".

The audit's open questions (L1) that the report must answer:
- WebKit on the iPad and iPhone: webm video, SVG animations, memory.
- Real image memory and decode cost.
- A real vault: metadata cache and link resolution cost.
- Real Habitica latency and 429s.
- Whether the app is relaunched after being killed in the background.

- **S1 The command.** "un comando de diagnóstico que solo mida y muestre los tiempos".
  - Command `show-performance-report`, named "Show performance report". It opens a modal that says it is measuring, then shows the report as text, with a "Copy report" button (Notice "Report copied").
  - The modal copy exists in English and Spanish, like the rest of the UI. The report body is in English: it is a technical artifact meant to be pasted back for analysis (assumption).
  - It measures and reports only. It writes nothing to the vault and changes no behavior.
- **S2 Recording during normal use (passive).** "para tener todos los datos que necesitamos".
  - The plugin records, in memory on the device, small ring buffers. Assumption: about 50 spans, 60 requests and 20 view events.
    - How long the plugin's `onload` took.
    - How long each use case run from the view took: `loadHome`, `loadAvatar.read`, `syncQuests`, `syncGame`, `syncCampaigns`, `loadWeekReport`, `loadTitles`, `loadLibrary`, `loadShop`. Each entry carries its outcome: ok or failed.
    - Every Habitica request: method, endpoint path with task ids replaced by `:id`, status (or `failed` when the network rejects or the request times out), and duration in ms.
    - Each opening and closing of the Dromos view, with its time.
    - The frames of the first 5 s after the view opens, from `requestAnimationFrame` in the view's own window: frames counted, frames slower than 50 ms, and the slowest one.
  - The plugin loads of the last days persist on the device (assumption: the last 10, with time and duration) through the existing `DeviceStore` (local storage, never the vault and never `data.json`). They show whether the app was relaunched after the OS killed it.
  - Recording must not slow anything down: a few `performance.now()` calls and array pushes, no timers while idle, no writes except the persisted plugin load.
- **S3 Measurements when the command runs (active).** These run without any Habitica request, so the 30/min limit is never spent on diagnostics (assumption).
  - Device:
    - Obsidian `Platform` flags (desktop app, mobile app, phone, tablet, iOS, Android).
    - Viewport in CSS px, `devicePixelRatio`, `navigator.hardwareConcurrency`, `navigator.deviceMemory` when the engine exposes it.
    - `performance.memory` heap when the engine exposes it.
    - Obsidian `apiVersion` and the plugin version.
  - Video:
    - `canPlayType` for `video/webm; codecs="vp9"` and `vp8`.
    - Whether one `.webm` from the art folder actually loads in a muted `<video>`: `loaded`, `error` or `timeout` after 5 s, and the time it took.
    - It reports "no video" when the folder has none.
  - Art:
    - For each image painting in `<Dromos folder>/Arte/` (webp, png, jpg), one at a time: natural width and height, decoded size in MB (w×h×4/1e6), and the time `HTMLImageElement.decode()` took.
    - The pixel width the screen actually needs (viewport width × `devicePixelRatio`) is given once, to compare against.
    - A per-image timeout of 10 s reports `timeout`.
  - Vault reads, each run once and timed, with counts:
    - The markdown file count.
    - Ledger `readAll`: rows, unreadable rows.
    - Skills list, campaigns `listActive` and `listCompleted`, areas, books, resources, the app notes read, and `LoadAvatar.read` end to end.
  - Frames:
    - 5 s of `requestAnimationFrame` sampling while the modal is open: frames, frames over 50 ms, the slowest frame.
    - Long tasks through `PerformanceObserver('longtask')` when supported, otherwise "not supported".
    - It also states whether the Dromos view was visible during the sample, because the scene's loops pause out of sight.
- **S4 The report.**
  - One Markdown text with sections in this order: Device, Plugin loads, View, Use cases, Habitica requests, Frames, Vault reads, Art, Video.
  - A value that was not measured says why ("not supported", "view not open", "no paintings") and is never omitted silently or shown as `NaN`.
  - Times in ms with no decimals; sizes in MB with one decimal.
- **S5 Privacy.** From CLAUDE.md: "The Habitica token lives only in the plugin's `data.json` (masked input). It must never reach the console or any vault note."
  - The report and the recordings never contain the Habitica token or user ID, note titles, or note paths. Art file names from the art folder are allowed.
  - The request recorder reads only the method, the URL and the status, never the headers.
  - Nothing leaves the device. Copying is the user's own action.
- **S6 Docs.** A README section explains the command, what it measures, and that nothing leaves the device. A CHANGELOG entry goes under `Unreleased`.

## Tasks

| ID | Specs | Task | Route | Status | Commit |
|---|---|---|---|---|---|
| T1 | S2, S5 | Recording: perf log (application), timed use-case decorator, timed HTTP decorator with endpoint sanitizing, plugin-load persistence, view open/close and the first-5-s frame sampler; wired in `createDromos`, `main.ts`, `DromosView`. Tests for the pure parts. | delegated (context backstop) | done: tests 201 files / 2772 passed, lint 0 errors, build ok | c421fb7 |
| T2 | S1, S3, S4, S5, S6 | On-demand probes (device, video, art, vault reads, frames), the report formatter, the modal with Copy, the command, i18n en/es, README and CHANGELOG. Tests for the formatter and pure helpers. | delegated (context backstop, continuation of T1's writer) | done: tests 202 files / 2794 passed, lint 0 errors, build ok; browser run on an emulated phone (L4); verifier PASS, no blockers (L5) | (this commit) |
| T3 | S1-S6 | Release with the user's go-ahead; run on phone, iPad, laptop and desktop; read the reports and close the audit. | inline | done: 0.33.0 released (L6); reports from an Android phone, an Android tablet and the PC read (L7); no laptop or iOS report | bc0f769 (tag 0.33.0) |

Risk: item 2. The HTTP decorator sits next to the credentials headers, and S5 forbids the token in any output. An independent check reads the decorator and the report for any path to headers or credentials.

## Log

- **L1 (2026-12-16)**, the user's original request: "chat quisiera que realizaras una prueba de rendimiento de  esta aplicacion o mejor dicho de esta extension de obsidian, quiero que mires como se comporta y se comportaria tanto en mobile, laptop, pc y tablet, mira todos los escenarios posibles y saca los resultados posibles, quiero ver quizas huecos, funcionalidades y vistas que n os puedan estar  causando  cuello de botella para que lo solucionemos". Then: "que tal si primero terminamos de ver todo lo que  necesitamos ver, que nos haria falta confirmar".
  - Audit results so far, measured in headless Chromium with CPU throttling (scratch harness).
  - Main-thread long tasks on open:
    - Today (300 ledger rows): 73 ms on PC, 112 ms on a mid phone, 360 ms on a low phone.
    - At 3 years (11k rows): 209 ms on PC, 968 ms on a mid phone, 1.7 s on a low phone.
  - The idle home causes 60 style recalcs per second, which is about 8-14% of the CPU on phones.
  - Both theme variants of the art are downloaded, each image about 17 MB decoded.
  - Habitica makes 6 to 19-21 requests per open, with no backoff on 429.
- **L2 (2026-12-16)**, Claude's proposal (quoted in Specs).
- **L3 (2026-12-16)**, the user: "estaria bien, para tener todos los datos que necesitamos para el  diagnostico y asi poder ver como lo mejoramos".
  - The feature document was created.
  - Route: the parent context is long after the audit, so the writes are delegated under the context backstop.
- **L4 (2026-12-16)**, T2 built by the writer: tests 202 files and 2794 passed, lint 0 errors, build ok.
  - Parent functional check: the real `runPerformanceProbes` and `formatPerformanceReport` ran in headless Chromium, emulating a mid phone (390×844, DPR 3, CPU 6x), with an obsidian shim and the 66 real paintings and 14 webm files of the vault.
  - The report came out with all nine sections in 5.7 s.
  - The fake request headers carried `SECRET-TOKEN-123` and `USER-ID-456`, and neither appears in the report.
  - The 429 is counted, a failing vault read says `failed`, the total decoded art is 267.6 MB against a needed width of 1170 px, and webm loaded.
  - The independent verifier for Risk item 2 was launched.
- **L5 (2026-12-16)**, independent verifier (Risk item 2): no blockers.
  - S5 privacy, nothing leaves the device, behavior preservation (the proxy keeps `this` on the original), lifecycle and tests: all PASS.
  - Non-blocking concerns, kept:
    - The probe adapter imports `application/diagnostics` types and `frameStats`. Accepted as an inward dependency; the stale comment in `timedHttp.ts` was corrected.
    - Closing the modal mid-probe lets an in-flight decode or video load run to its timeout, which is bounded.
    - Deduplicated `syncCampaigns` callers each record a span.
  - Next: T3, the release, needs the user's go-ahead.
- **L6 (2026-12-17)**, the user: "si dale  porfavor", accepting the merge to `main` and the 0.33.0 release.
  - The feature was merged `--no-ff` into `main` (77df86a).
  - On `release/0.33.0`: the changelog was dated (a853dc9) and `npm version minor` ran (bc0f769, tag `0.33.0`). The release branch was merged into `main`.
  - Checks before the tag: lint 0 errors, tests 2794 passed, build ok.
  - Next: the user runs **Show performance report** on the phone, the iPad, the laptop and the PC and pastes each report.
- **L7 (2026-12-17)**, the user pasted three reports (Dromos 0.33.0, Obsidian API 1.15.1):
  - Android phone: 384×853 at 2.81×, 8 GB.
  - Android tablet: 1200×800 at 2×, 4 GB.
  - Desktop: 1920×1048 at 1×, 32 GB.
  - No laptop or iOS report.
  - **Open, first 5 s:**

    | Device | Frames over 50 ms | Slowest frame | Frame rate |
    |---|---|---|---|
    | Phone | 10 | 292 ms | |
    | Tablet | 12 | 283 ms | 181 frames, about 36 fps |
    | Desktop | 0 | 33 ms | |

  - **Steady sample:**
    - Phone: 5 frames over 50 ms, slowest 133 ms, 3 long tasks totalling 185 ms.
    - Tablet and desktop: clean.
  - **Habitica:** 11 requests per open on every device.
    - `dailys` ×3, `todos` ×3, `completedTodos` ×2, `tags` ×1.
    - `GET /tasks/:id` ×2, which return 404 on every open: linked to-dos Habitica no longer has, settled against the ledger (ADR-021) each time.
    - Requests take about 400 ms on mobile and 130 ms on desktop.
    - syncCampaigns takes 2.3 s on the phone and 0.8 s on desktop.
  - **Not bottlenecks:**
    - plugin load: 8–31 ms
    - vault reads: 6 ms or less at 569 notes
    - JS heap: about 90 MB
    - webm: VP9 loads in 18–65 ms
  - **Art:** each painting is about 17 MB decoded; decode takes 40–80 ms on mobile and 10–20 ms on desktop. The width each screen needs:
    - phone: 1080 px
    - tablet: 2400 px
    - desktop: 1920 px
    - the paintings: 2048–3936 px
  - **Data finding, not performance:** the ledger has rows a parser cannot read.
    - 2026-12 has 78 unreadable lines and 2026-11 has 5.
    - Shapes: dates such as `2026-12-099` and `2026-12-1111`, and two rows fused on one line.
    - This is the signature of a text merge of concurrent appends: several devices open Dromos minutes apart and append the same Habitica completions before Obsidian Sync (the core `sync` plugin is on) delivers the other copy. The phone read 141 rows and the tablet 172 at nearly the same time.
    - Checked offline against the vault copy: each of the 83 broken lines has a readable row with the same date and first Habitica id, and `uniqueRows` drops the 38 exact repeats. So no XP is lost yet. A future merge can break a row that has no twin.
  - Next: the user chooses what to fix first. The proposal is the ledger (data integrity), then Habitica dedupe, then screen-sized art and a single refresh on open.
