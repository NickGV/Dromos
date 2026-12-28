# The letter of the week, and "Your week" from Sunday to Saturday

Objective: the plugin side of M12 (version 1.1). Dromos shows the weekly letter Esdras writes, and "Your week" covers the letter's week with more data. Contracts: Dromos ADR-024 (the letter) and ADR-022 (the notes of Kairos and Cheshbon), in the vault.
Branch `feat/weekly-letter`, in the worktree `../dromos-worktrees/weekly-letter`. Delivery: work-unit commits, merged only after 1.0.0 is out and the user asks. Runner: Vitest (`npm test`), then `npm run lint` and `npm run build`.

## Specs

- **S1 The week.** "'Tu semana' covers Sunday to Saturday, the same week as the letter, built from Cheshbon daily notes." The card shows the last complete Sunday-to-Saturday week by the clock's local date: on Sunday 2026-12-27 it is 2026-12-20 to 2026-12-26. The Chronicle keeps its Monday-to-Sunday weeks.
- **S2 More data.** "Extend it with unlocks, notifications, focus, total screen time and categories." From frontmatter only: `unlocks`, `notifications`, `focus_minutes`, `total_screen_minutes` of `kairos-day`, and `categories` of the daily `cheshbon-spending-note`, added by `id`, never by `name`. `focus_minutes` also counts the focus blocks the user skipped; every note has it.
- **S3 Missing is missing.** "Missing data is shown as missing, never as zero. No gold, no penalties." A key that is absent, `null` or invalid is no data. With notes for only part of the week the card says so ("5 de 7 días"). Gold, merchants, accounts, `first_app` and written reasons are never read.
- **S4 Weeks with a weekly note only.** Cheshbon writes daily or weekly notes, never both, and a Monday-to-Sunday note cannot be split. The money half then shows no figures: "Cheshbon anotó esta semana de lunes a domingo; no hay gasto por día." With no note at all: "Sin notas diarias de Cheshbon esta semana."
- **S5 Late notes.** Cheshbon is late by its newest note of either kind: a daily one older than the day before yesterday, as Kairos; a weekly one that ended more than 8 days ago, as before.
- **S6 Reading the letter.** "Read notes of type dromos-letter (Dromos/Letters/YYYY-MM-DD.md, frontmatter type, created, start, end). Read by type, never write them." One letter per `start`; a copy such as "2026-12-20 (1).md" counts once. The newest letter by `start` is the one shown.
- **S7 The sealed letter.** "'Tu semana' card: sealed letter at its foot ('Carta nueva' / 'Leída'), opening a modal that renders the note body as Markdown, closed with 'Doblar la carta'. Read state goes in localStorage, per device." The foot shows folded or open. The mark keeps `start` and a hash of the text, so a letter Esdras rewrites is new again. With a letter and no app notes, the card is still drawn.
- **S8 Titles by dates.** The modal reads "Carta de Esdras" and, on its own line, "Del 20 al 26 de diciembre de 2026"; the foot reads "Carta de la semana · 20–26 dic", across months "27 dic – 2 ene". No week number.
- **S9 Mockup fixes that apply** (vault, `08-Visual-Design.md`): the letter's scrollbar is dark in the dark theme; on a phone the title never leaves a hanging "·"; "over the limit" has one meaning, some app in `exceeded`; a stopped app is dated by its last note.
- **S10 Out of 1.1.** The figures in the margin wait until the letter skill fixes its headings. The strip, the category bars and the budget meter can come from frontmatter; the dial of attempts cannot, its hours are only in the body of the Kairos note, and neither can the cap line, the limits are not in the frontmatter. Subtasks in campaign tasks are a separate M12 task.
- **S11 Limits.** "Do not merge to main, tag or release anything until 1.0.0 is out. The M13 stability window runs from 2026-12-28 to 2027-01-11 and any behavior change restarts it." `npm run install:local` is not run from this branch against the Logos vault, only against a scratch vault.

Acceptance on real data, 2026-12-20 to 2026-12-26: 3 h 43 min in watched apps, 28 h 2 min of screen, 384 unlocks, 502 notifications, 0 min of focus, 7 of 7 days over the free limit, and the line of S4 for the money.

## Tasks

| ID | Specs | Task | Route | Status | Commit |
|----|-------|------|-------|--------|--------|
| T1 | S1-S5 | The week and its data: `domain/report`, `appNoteMapper` | inline | done: 31 tests RED, then GREEN | `da8746f` |
| T2 | S1-S5 | The card: `weekReportView`, `WeekReportCard`, strings, styles | inline | done: RED, then GREEN; suite 222 files, 3128 tests | `da8746f` |
| T3 | S6 | Reading the letter: domain, port, adapter, use case | inline | done: RED, then GREEN | `72f7edf` |
| T4 | S7-S9 | The sealed letter and its modal, README, CHANGELOG | inline | done: RED, then GREEN; suite 226 files, 3155 tests | `e4f94c9` |
| T5 | S1-S9 | Renders on desktop and at 360 px, light and dark, for the user | inline | done: rendered and checked in Chrome, approved by the user on 2026-12-28 | `dab8dd0` |
| U1 | S4 | The user: switch Cheshbon to daily notes on Monday 2027-01-11, after the weekly note `2027-W01` lands, then "write a note now" | the user | pending | phone |
| R1 | S11 | Merge and release 1.1 after 1.0.0, with the user's go-ahead | inline | pending | |

## Log

- **L1** (2026-12-28, user):

  > Dromos: start M12 (version 1.1), the plugin side of the weekly letter, on a feature branch.
  >
  > Constraints
  > - Do not merge to main, tag or release anything until 1.0.0 is out. The M13 stability window runs from 2026-12-28 to 2027-01-11 and any behavior change restarts it.
  > - Plan first and show me the plan before writing code.
  >
  > Read first (vault ~/Documents/logos, folder "02 - Projects/Dromos")
  > - 03-Tech-Decisions.md: ADR-024 (weekly letter) and ADR-022 (Kairos and Cheshbon notes).
  > - 02-Phases.md: section M12.
  > - 08-Visual-Design.md: "La carta de la semana (M12)", with its mockups and the list of pending fixes. Where it says Monday or Monday-to-Sunday, ADR-024 wins.
  >
  > Scope
  > 1. Read notes of type dromos-letter (Dromos/Letters/YYYY-MM-DD.md, frontmatter type, created, start, end). Read by type, never write them.
  > 2. "Tu semana" card: sealed letter at its foot ("Carta nueva" / "Leída"), opening a modal that renders the note body as Markdown, closed with "Doblar la carta". Read state goes in localStorage, per device.
  > 3. "Tu semana" covers Sunday to Saturday, the same week as the letter, built from Cheshbon daily notes. Extend it with unlocks, notifications, focus, total screen time and categories.
  > 4. Missing data is shown as missing, never as zero. No gold, no penalties.
  >
  > Open points to raise with me, not to decide on your own
  > - The letter skill does not exist yet, so the body has no fixed structure. Say whether the margin figures can be computed from the app notes by the plugin.
  > - Cheshbon weekly notes run Monday to Sunday and cannot be split into a Sunday-to-Saturday week. Propose what the card shows for those weeks.
  > - The mockups title the letter "Semana 47"; with a Sunday start, propose a title based on the date range.
  >
  > Out of scope: subtasks in campaign tasks (separate M12 task).

- **L2** (2026-12-28): what was found before planning. `Cheshbon/` holds seven notes, all weekly, and no daily one. Cheshbon (`NotePeriod.kt`, `WriteSpendingNoteUseCase.kt`) writes one cadence at a time, and in daily mode only yesterday's note, with no backfill. Switched during the M13 window, the released card would lose its money from 2027-01-04 and say Cheshbon is late from 2027-01-05. The 21 Kairos notes without `type` end on 2026-11-20, so no week the card can show has one: the M12 criterion about them needs no code.
- **L3** (2026-12-28, user): "perfeco hagamosle asi", to the plan and its four recommendations: Cheshbon goes daily on 2027-01-11 (U1), no margin figures in 1.1 (S10), one line and no figures for a week with a weekly note only (S4), and the title by dates (S8).
- **L4** (2026-12-28): baseline on `3a419f6` in the worktree: `npm test`, `npm run lint` (0 errors, 4 warnings) and `npm run build` pass.
- **L5** (2026-12-28): the card and the letter rendered in Chrome with the real `HomeScreen`, `styles.css`, Obsidian 1.16.2's own `app.css`, the real notes of the vault (read only) and a sample letter, at 1100 px and 360 px, light and dark. The week of 2026-12-20 reads 3 h 43 min, 28 h 2 min, 384, 502, 0 min and 7 of 7 days, as the vault asks. Checked by script: new becomes read, it folds with the button and with Escape, the focus returns to the sealed letter, it is still read after a reload, and nothing scrolls sideways. With no app notes and no letter, the home's HTML is identical to `main`'s. Not checked: a real Obsidian, and Android.
- **L6** (2026-12-28): the renders found two defects, fixed in `e4f94c9`. On a phone Obsidian scrolls `.modal-content` (`.is-phone .modal-content { overflow: auto }`), so a long letter left its sheet behind; and the text showed below the fold button. The first one is also in the released stage, titles and confirmation cards when they are taller than the screen (seen with `main`'s stylesheet, not on a device). It is out of this branch: a fix for 0.37.x or for 1.1 is the user's decision.
- **L7** (2026-12-28, user): "si lo apruebo", to the renders of the card and the letter. The branch is complete and waits for 1.0.0: U1 and R1 stay open, and so does the check in a real Obsidian and on Android, before the release. The phone defect of the released cards (L6) was recommended for 1.1, unless the user sees it on their phone; not decided yet.
