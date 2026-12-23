# Dromos documentation

Dromos shows your productive life as a calm RPG inside Obsidian. Your notes hold the state, Habitica holds the tasks, and Dromos shows the race.

## Quick path

1. [Install it and fill in the settings](installation.md).
2. [Connect Habitica](habitica.md).
3. Open the **Dromos** tab and select **Sync**.

## Find what you need

| You want to | Read |
|---|---|
| Install, update or remove Dromos | [Installation](installation.md) |
| Connect your account, tag tasks, understand XP | [Habitica](habitica.md) |
| Write or read a note Dromos uses | [Note formats](frontmatter.md) |
| Fix something that looks wrong | [FAQ](faq.md) |
| See what each part of the tab shows | [What the view shows](../README.md#what-the-view-shows) |
| Change the XP table, the curves or the ranks | [Changing the rules](../README.md#changing-the-rules) |
| See what changed in each version | [Changelog](../CHANGELOG.md) |

## Who writes what

| Note | Written by | Dromos does |
|---|---|---|
| `Dromos/Character.md` | You: `name`, `title` | Writes the level, the XP and the stats |
| `Dromos/Skills/<id>.md` | You or your guide: the definition | Writes the unlock, the level and the XP |
| `Dromos/Ledger/YYYY-MM.<device>.md` | Dromos only, each device its own note | Adds rows; when it writes, removes exact repeated copies and keeps the first. The old shared `YYYY-MM.md` notes are still read and never written; **Repair the ledger** removes their broken lines that only hold copies of readable rows |
| `Dromos/Rules.md` | You, optional | Only reads it |
| `Dromos/Briefing.md` | Esdras, your guide | Only reads it |
| Project and research notes | You or your guide | Only writes `habitica_id` when you send something to Habitica |

The `Dromos` folder is the default; you can choose another in the settings.
