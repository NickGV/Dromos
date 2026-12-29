# Dromos documentation

Dromos shows your productive life as a calm RPG inside Obsidian. Your notes hold the knowledge, your own server holds the tasks and the progress, and Dromos shows the race.

## Quick path

1. [Install it and fill in the settings](installation.md).
2. [Connect your server](server.md#connect-it).
3. Open the **Dromos** tab and select **Sync**.

## Find what you need

| You want to | Read |
|---|---|
| Install, update or remove Dromos | [Installation](installation.md) |
| Connect your server, understand XP and gold, play without a connection | [Your server](server.md) |
| Bring your history from Habitica | [Moving from Habitica](habitica.md) |
| Write or read a note Dromos uses | [Note formats](frontmatter.md) |
| Fix something that looks wrong | [FAQ](faq.md) |
| See what each part of the tab shows | [What the view shows](../README.md#what-the-view-shows) |
| Change the XP table, the curves or the ranks | [Changing the rules](../README.md#changing-the-rules) |
| See what changed in each version | [Changelog](../CHANGELOG.md) |

## Who writes what

| Note | Written by | Dromos does |
|---|---|---|
| `Dromos/Character.md` | You: `name` | Reads the name. [The copy in the vault](frontmatter.md#copy-in-the-vault) writes the level, the XP and the stats |
| `Dromos/Skills/<id>.md` | You or your guide: the definition | Reads the definition. The copy writes the unlock, the level and the XP |
| `Dromos/Ledger/YYYY-MM.server.md` | Dromos only | The copy adds the rows of the game. The notes of before the server are not read nor written |
| `Dromos/Rules.md` | You, optional | Only reads it |
| `Dromos/Briefing.md` | Esdras, your guide | Only reads it |
| `Dromos/Shop.md` | Esdras: [his offers](server.md#esdrass-offers) | Only reads it |
| `Dromos/Purse.md` | Dromos only: [the purse](server.md#the-purse) | The copy adds a row for each purchase and each level bonus |
| `Dromos/Titles.md` | Esdras: the titles he grants you | Only reads it; the title you choose is kept on your server |
| Project and area notes | You or your guide | Only writes the `habitica_id` of a task or habit, when you send it to your quests or link it |
| Research and study session notes | You or your guide | Only reads them |
| [Book](frontmatter.md#book) notes | Esdras creates them; the reflection is yours | Writes `status`, `started`, `finished` and `habitica_id` when you start and finish reading |
| Resource notes (the archive) | Esdras creates them; what they left you is yours | Only writes `finished`, when you mark one as read, watched or listened to |

The `Dromos` folder is the default; you can choose another in the settings.
