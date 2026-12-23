# Note formats

Every note Dromos uses is plain Markdown with YAML frontmatter. A missing or wrongly typed field falls back to a default; it never breaks the view.

**Avoid comments inside the frontmatter of notes Dromos writes:** Obsidian rewrites the frontmatter when Dromos saves, so comments may be lost.

**Days are America/Bogota's.** Every "day" below is the calendar day in that time zone, whatever your device says. Dromos does not read your zone yet.

| Note | Section |
|---|---|
| `Character.md` | [Character](#character) |
| `Skills/<id>.md` | [Skill](#skill) |
| `README.md` of a project | [Project](#project) |
| A research and its sessions | [Research](#research) |
| A book, `type: book` | [Book](#book) |
| `Ledger/YYYY-MM.<device>.md` | [Ledger](#ledger) |
| `Briefing.md` | [Briefing](#briefing) |
| `Rules.md` | [Changing the rules](../README.md#changing-the-rules) |

## Character

`<folder>/Character.md`. You write `name` and `title`; Dromos writes the rest.

```yaml
---
type: dromos-character
created: 2026-10-28
name: Nicolás
title: Corredor
---
```

| Field | Written by | Meaning |
|---|---|---|
| `name`, `title` | You | Shown on the card |
| `level`, `total_xp`, `xp_to_next` | Dromos | Derived from the ledger |
| `stats` | Dromos | `fuerza`, `vitalidad`, `inteligencia`, `sabiduria`, `espiritu`, `disciplina` |
| `game_start` | Dromos | The day of the first sync; nothing before it counts |
| `last_sync` | Dromos | The last sync that changed something, not the last sync that ran |
| `updated_by` | Dromos | `dromos` |

## Skill

`<folder>/Skills/<id>.md`. The file name is the id, and it must be lowercase with no spaces: tags are read in lowercase, so `Lector.md` would pass as a note and never receive a quest.

```yaml
---
type: dromos-skill
created: 2026-10-31
id: centinela
name: "Centinela"
icon: 🛡️
stat: disciplina
description: "Proteger la atención con deep work."
habitica_tag: skill/centinela
ranks:
  - name: "Distraído"
    description: "Su atención se la lleva el teléfono."
requirements:
  - { kind: habit, days: 21 }
  - { kind: quests, count: 5 }
  - { kind: campaigns, count: 1 }
  - { kind: manual, id: deep-work-test, text: "Pasar el Deep Work Test", confirmed: false, confirmed_on: null }
---
```

| Field | Rule |
|---|---|
| `type` | Must be `dromos-skill`; any other note in the folder is ignored, with no message |
| `id` | Optional; if present it must equal the file name |
| `stat` | Required, one of the six stats |
| `habitica_tag` | Optional; if present it must be `skill/<id>` |
| `ranks` | Up to five, in order; they apply at levels 1, 5, 10, 15 and 20 |
| `requirements` | All must be met, and a skill with none never unlocks. See [what each kind counts](habitica.md#what-unlocks-a-skill) |

Dromos writes `unlocked`, `unlocked_on`, `level`, `xp` and `xp_to_next`. An `unlocked: true` you set by hand also counts, and it stays.

A note with a wrong `id`, `stat`, tag or requirement is not read at all, and the Skills section names it with the reason. A requirement that cannot be read is never skipped, because that would make the skill easier to unlock.

## Project

The `README.md` of a folder under `02 - Projects/`, with `type: index`. It shows as a campaign while `status` is `active`.

```yaml
---
type: index
title: Kairos
status: active
priority: high
created: 2026-10-05
skill: desarrollador
stale_after_days: 30
phases:
  - { id: m1, name: "First screen", status: active }
tasks:
  - { title: "Build the screen", phase: m1, habitica_id: null, skill: desarrollador }
habits:
  - { title: "Code every morning", days: 21, skill: desarrollador, habitica_id: null }
  - { title: "Fuerza para la espalda", repeat: [mon, wed, fri], habitica_id: null }
  - title: "Rutina de mañana"
    checklist: [Agua, Estirar, Tender la cama]
    habitica_id: null
---
```

| Field | Rule | Default |
|---|---|---|
| `title` | Shown on the card. Write it: without it the card reads "README" | The file name |
| `status` | `planning`, `active`, `paused`, `completed` or `archived`. Only `active` shows as a card, and `completed` counts for skills | None: with no `status` there is no card |
| `priority` | `high`, `medium` or `low`; it orders the cards | `low` |
| `skill` | One id or a list; a task with no `skill` trains these | None |
| `stale_after_days` | Overrides the setting for this campaign | The setting |
| `phases[].status` | Same values as `status` | `planning` |
| `tasks[].habitica_id` | Written by **Send to Habitica**, or by **Link existing** with the id of a to-do you picked; a task is done when its to-do is completed | None |
| `habits[].days` | Streak days that build the habit: with a positive whole number, a habit you are building, shown over its target and "built" once reached; without one (or with anything else), a routine, shown with its streak alone (ADR-021) | None: a routine |
| `habits[].repeat` | The weekdays its daily repeats on: a list of `mon`, `tue`, `wed`, `thu`, `fri`, `sat`, `sun` (a single one may be written as text), in any case; an unknown or empty entry is dropped | Every day: also when the list is empty or none of its entries is a weekday |
| `habits[].checklist` | The items of its daily's checklist, as texts; blank items are dropped. Sent only when the daily is created: editing it later changes nothing in Habitica | None |
| `habits[].habitica_id` | Written by **Send to Habitica**, and replaced by **Send again** only while it is still the id Habitica no longer has | None |

On screen the habits are **Dailies**: each shows its days ("Mon · Wed · Fri" or "Every day") and its checklist count ("5 items"). The same fields, rules and screen apply to the `habits` of an area note (`type: archeion`, ADR-017). The key stays `habits`: notes written before ADR-021 read as before, since they all write `days`.

An entry with no `id` (phase) or no `title` (task, habit) is left out. `deadline`, `area` and a task's `resources` are read, but nothing shows them yet.

## Research

A note with `type: research` under `03 - Areas/<Area>/Estudio/`. It shares `status`, `priority`, `area` and `phases` with a project. Its progress counts completed phases.

Its tasks are its study sessions: notes with `type: study-session` that link back to it.

```yaml
---
type: study-session
research: "[[Estudio - Libros Apócrifos]]"
session: 5
phase: contexto
status: active
habitica_id: 3f2a1c8e-...
created: 2026-10-30
---
```

A session counts as done with `status: completed`. Dromos only reads these notes.

## Book

A note with `type: book`, wherever it lives. Esdras creates it in `03 - Areas/Bibliotheke/` as `<Title> - <Author>.md`, from `Templates/book.md`. After that, Dromos writes only `status`, `started`, `finished` and `habitica_id`; the body is yours.

```yaml
---
type: book
title: "Klara y el Sol"
author: "Kazuo Ishiguro"
shelf: "Ficción"
status: active
started: 2026-11-07
habitica_id: 3f2a1c8e-...
created: 2026-11-06
---
```

| Field | Written by | Rule | Default |
|---|---|---|---|
| `title` | Esdras | The title alone, without the author | The file name |
| `author` | Esdras | | None |
| `shelf` | Esdras, with you | One shelf, written as it should read ("Teología"). Shelves that differ only in case are one shelf, named as its first book by title writes it | No shelf ("Sin estante"), listed last |
| `status` | Esdras creates it `planning`, or `completed` for a book you already read; then Dromos | `planning` pending, `active` reading, `paused` paused, `completed` finished. `archived` has no use yet | `planning` |
| `started`, `finished` | Dromos, when you start and finish the book | `YYYY-MM-DD` | None |
| `habitica_id` | Dromos, when you start the book | The reading to-do in Habitica. Dromos never replaces one that is already there | None |

### The reflection

Four sections, with these headings at any level, in this order:

1. `## De qué trata`
2. `## Qué me quedó`
3. `## Qué cambia en mí`
4. `## Con qué lo conecto`

A section runs from its heading to the next heading of the same or a higher level (`##` or `#` after a `##`), so its sub-headings belong to it: a `### Cita` with its quote under `## Qué me quedó` is part of that section. A section has text when a paragraph, list, quote, callout, table, code block, math or HTML sits in it. A comment (`%% %%`) or a horizontal rule alone does not count. A missing heading, or one spelled another way, is an empty section; if a heading appears twice, the first one counts. Whether a section has text, and so the seal, comes from Obsidian's cache of the note, never the text itself, so the other sections of the note never count.

The book card shows what you wrote in each section, read-only and rendered as the note (links open the note they point to), but the seal still comes from the headings in the cache: a section the cache does not count says "Sin escribir todavía" whatever it holds.

**A book is sealed** when its `status` is `completed` and all four sections have text. A `completed` book with any section empty shows as missing its reflection ("Falta la reflexión"), not sealed.

## Ledger

`<folder>/Ledger/YYYY-MM.<device>.md`, one note a month for each device, for example `2026-12.phone-k3x9.md`. Dromos adds rows, and every level comes from them.

- **Each device writes only its own notes.** Its name is made once, the first time it writes the ledger: `desktop`, `phone` or `tablet`, a dash and four characters (`0-9`, `a-z`). It is kept on that device only, never in `data.json` or a note, because Obsidian Sync shares those and every device would take the same name. Before this, every device appended to one note a month, and Sync merged their simultaneous edits as text: dates grew a digit (`2026-12-099`) and rows fused on one line.
- **Dromos reads all of them as one table.** Every note of the folder named `YYYY-MM.md` or `YYYY-MM.<device>.md` is read: by month, then the old shared `YYYY-MM.md`, then the devices by name. The same order on every device keeps repeats and levels the same everywhere.
- **The old `YYYY-MM.md` notes** are still read and never written again.
- **Repeats.** When it writes to its note, Dromos also removes any row of that table that repeats an earlier row cell for cell, keeping the first copy. A row repeated across notes counts once.

| Column | Meaning |
|---|---|
| `date` | The day, `YYYY-MM-DD` |
| `habitica_id` | The task |
| `task` | Its title then |
| `kind` | `todo` or `daily` |
| `skill` | One row per tagged skill; empty with no tag |
| `xp` | What this row pays; a `revert` is negative |
| `source` | `complete`, `revert` or `streak` |
| `n` | Which completion of that task this is |

Do not edit rows by hand: a damaged row is listed as unreadable, and Dromos may add that change again. A row repeated exactly counts once, in the same note or in two. So do two rows of a to-do with the same task, source, `n` and skill but different dates, which a device that was out of date can write; only the first counts.

### Repair the ledger

The command **Repair the ledger** cleans the damage of the old shared notes. It looks at every unreadable line of every ledger note and lists the ones that only hold copies of rows the ledger already reads. For each Habitica id in the line, the cells from that id up to the next id (or the end of the line) must have a readable twin in any note: a row with the same id, dated on the first `YYYY-MM-DD` the line holds, whose `kind`, `skill` (an empty cell when it has none) and `xp` appear in those cells, and whose `source` appears followed by its `n`. That covers a date with an extra digit and two complete rows fused on one line. A window shows how many lines would go from each note and how many unreadable lines stay; only **Remove** changes anything, and it removes exactly those lines, after checking them again as it writes: a line whose twin has gone by then stays. It never touches a readable row, the frontmatter or the text around the table. A line with no id, a fragment with no source cell, or a row with no readable twin (a streak bonus, an uncheck, or another skill's row) stays for you to fix.

## Briefing

`<folder>/Briefing.md`, written by Esdras with `/dromos-briefing`. Dromos only reads it, when the tab opens and on **Sync**.

```yaml
---
type: dromos-briefing
created: 2026-11-03
mission:
  title: "Close the sign-up screen of Kairos"
  why: "It is the campaign with the nearest deadline."
near_unlock:
  skill: lector
---

Shalom. Today the race asks for one thing.
```

| Field | Rule |
|---|---|
| `created` | The day, `YYYY-MM-DD`. Today's letter is headed "Letter from Esdras · today"; one of another day, or with no date, is dimmed and headed "Last letter · 2 Nov" (or "Last letter") |
| `mission.title`, `mission.why` | The title heads the folded panel, cut at two lines; the why opens the unrolled letter, with text in backticks shown as code and no other markdown. No title, no mission |
| `near_unlock.skill` | A skill id; shown only while that skill is locked, and Dromos works out what it still asks |
| Body | Rendered as a note, with links you can follow. The panel signs it, so the body should not. It should not start with a `---` line |
