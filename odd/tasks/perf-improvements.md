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
  - It lists, per note, each unreadable line where every Habitica id has a readable row in the ledger, dated on the first `YYYY-MM-DD` the line starts with.
  - It shows the count in a confirmation modal.
  - Only on confirm, it removes those lines.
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

## Tasks

| ID | Specs | Task | Route | Status | Commit |
|---|---|---|---|---|---|
| T1 | S2, S3 | Habitica: shared lists, remembered deleted to-dos, 429 hold | delegated, writer A (parallel with T2 and T3) | pending | |
| T2 | S4, S5 | UI: one read on open, stable translator, memo, clock pause | delegated, writer B (parallel with T1 and T3) | pending | |
| T3 | S1 | Ledger per device and the repair command, in the worktree | delegated, writer C (parallel with T1 and T2) | pending | |
| T4 | S6 | Explore how the paintings are loaded, then the variants script and the picker | inline after T1 and T2 | pending | |
| T5 | S7 | Release `feat/perf` with the user's OK; the user reruns the reports | inline | pending | |
| T6 | S1, S7 | Hand-off to Esdras, then merge and release the ledger | inline, waits on Esdras | pending | |

Route evidence: T1, T2 and T3 are independent units with disjoint edit surfaces, each over 100 changed lines, launched together. `createDromos.ts` is owned by T1 in the main tree and by T3 in the worktree; git merges the two. T2 does not touch it. `CHANGELOG.md` and `README.md` are edited by the parent at the end.

## Log

- **L1 (2026-12-17)**, the user: "dale, entonces prepara el plan para seguir para mejorar lo mas posible todo el tema del rendimiento y me gustaria que junto con esdras definamos la version 1 para asi poder crear las tareas en la campain y poner finalizar la campain hasta la v1, eso estaria genial".
  - The plan's part 1 had six steps: ledger per device, Habitica from 11 to 4 or 5 requests, paintings sized to the screen, one read on open, lighter React, and an optional ledger cache and vault index.
  - It asked the user for two OKs: the ledger per device, and writing painting variants into `Dromos/Arte`.
- **L2 (2026-12-17)**, the user: "listo perfecto arranquemos entonces con la parte 1". This accepts the plan and both OKs.
- **L3.** Evidence for S1: Esdras's `dromos-briefing` skill reads `Dromos/Ledger/YYYY-MM.md`, so S1 waits on Esdras before release. ADR-015 (vault, `03-Tech-Decisions.md`) defines the ledger.
