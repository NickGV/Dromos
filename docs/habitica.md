# Moving from Habitica

Before version 2, Dromos read your tasks from Habitica. Now it uses [your own server](server.md), and Habitica is not asked for anything. Your history comes with you: the tasks, the ledger, the skills, the purse and the gold.

## Before you start

- You need the server running and a user created on it. The server has the import; its own guide tells how to run it.
- Open Dromos, still in the version before 2.0.0, on every device, select **Sync** and let the vault finish syncing. What was done and not synced would be lost.

## Move

1. Run the import without writing. It reads your Habitica account and the `Dromos` folder of the vault, changes nothing in either, and says what it would bring.
2. Solve what it calls a problem and read the warnings. A daily whose schedule the server does not have comes paused.
3. Run it again, writing. It brings everything or nothing, and compares the totals with `Character.md` and your skill notes.
4. Update Dromos on every device and [connect it](server.md#connect-it).

**Expected result:** the same level, the same skills and the same gold, rounded down.

## What changes

| Before | Now |
|---|---|
| Quests are completed in Habitica | They are completed in Dromos, also without a connection |
| `habitica_id` holds the id in Habitica | It holds the id on your server. The imported tasks keep theirs, so the notes need no change |
| Every device writes its ledger note | The ledger lives on the server. One device can [copy it into the vault](frontmatter.md#copy-in-the-vault) |
| **Rebuild state from ledger** and **Repair the ledger** | They are gone: the server keeps the totals, and the old notes are not written any more |
| Rewards are bought with Habitica's gold | The gold is of your server, and starts with what you had |

Your Habitica account stays as it was. Do not go on playing in both: what you do there after the import does not reach Dromos.

A `habitica_tag` in a skill note may stay; nothing uses it.
