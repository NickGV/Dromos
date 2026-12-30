# Your server

The tasks, the progress and the gold of Dromos live on a server of your own. Dromos shows them, sends what you do, and works out nothing twice: the rules of XP, levels and gold are applied there.

## Connect it

1. Write the **server address**, your **user ID** and the **key** under *Settings → Community plugins → Dromos*. The user ID and the key come from the server when they are created. Make one key for each device or app, with permission to read, play and edit.
2. Select **Check**. It says whose key it is and what it can do.
3. Open the Dromos tab, or select **Sync**.

**Expected result:** the sync line says "Synced" and today's quests appear.

The key stays in the plugin's `data.json`. Dromos never writes it to a note, logs it or shows it, and never sends it to an address that is not `https`, except `localhost`. If another tool syncs your `.obsidian` folder, that tool copies the file too.

If you come from Habitica, [move your history first](habitica.md).

## How quests turn into XP and gold

| Quest | XP by difficulty (trivial, easy, medium, hard) | Gold |
|---|---|---|
| To-do | 5, 10, 15, 25 | 1, 2, 3, 5 |
| Daily | 3, 5, 8, 12 | 1, 1, 2, 3 |
| Every 7 days of a daily's streak | 10 more | 5 more |
| Habit, for (+) or against (−) | None | 1 more, or 5 less |
| Each new level | | 10 times the level |

- Undoing a quest takes back what it paid.
- A quest counts once for the character and, in full, for each unlocked skill it feeds.
- A skill earns XP from the day after it unlocks.
- The gold never goes below zero.

These numbers are defaults; [you can change them](../README.md#changing-the-rules).

## What unlocks a skill

A skill unlocks when all its requirements are met, and an unlock is permanent.

| Requirement | What counts |
|---|---|
| `quests` | Different to-dos completed for it and not undone since. Dailies never count, and to-dos done while it is locked do |
| `campaigns` | Completed campaigns that name the skill |
| `habit` | The longest current streak among the dailies that feed it. A missed day starts it again |
| `manual` | Something you confirm yourself, with `confirmed: true` in the note |

## Days

- A daily can be marked today, and yesterday's until today ends. After that the day is closed and the streak starts again.
- A to-do counts on the day you complete it.
- A quest counts from the day the server got it. A daily made and done without a connection, and sent the day after, is there but not done: the line says so.

## Without a connection

Everything in the list works: what you do shows at once, waits on this device, and is sent in order when the server answers. Each change counts once, even when an answer is lost on the way. The sync line says how many wait. What the server refuses is dropped, and a line says which quest and why.

- Buying, and adding or deleting a reward, need a connection, and so does sending a task from a note.
- The changes wait on the device that made them. Open Dromos there again so they are sent.

## Campaign tasks

A project task or habit with no `habitica_id` shows **Send to your quests**. It creates the to-do or daily and writes its id back into the note, so the button disappears and repeating the click creates nothing. The field keeps the name it had with Habitica, so the notes of before still work. A habit beside the Library's desk, declared in an area note (`type: archeion`, ADR-017), works the same way.

A habit becomes a daily that repeats on its `repeat` days and starts with its `checklist` (ADR-021). The checklist is sent only then: editing it in the note later changes nothing in the daily. The streak target (`days`) is not sent; it only decides how Dromos shows the streak.

Two messages name an id, and both mean the quest already exists:

| Message | What to do |
|---|---|
| The id could not be saved in the note | Write it yourself as `habitica_id`. Sending again would create a second quest |
| A second one was created | Delete the quest with that id. This happens when the note was linked at the same moment from elsewhere |

**Link existing** links the task to a to-do you already have. Pick it from your open to-dos, filtered as you type, and only its id is written into the note. A to-do linked to a task of any campaign is not offered, so one never counts twice.

A task or daily you delete shows **Deleted on your server** and **Send again**, which creates it again and replaces its id in the note, only while the note still holds the id that was deleted. A task marked **Not found on your server** has an id your server never had: correct it or remove it in the note.

## Start reading a book

A pending book (`status: planning`) offers **Start reading** on its card in the Library. It creates one reading to-do, then writes `status: active`, `started` (today) and its `habitica_id` into the book note:

- It feeds the skill **lector**, and its notes hold the link to the book note.
- Its checklist has five items: finish reading, and the four questions of the reflection.

If the server fails, nothing is written and the book stays pending. A book that already has a `habitica_id` never gets a second to-do: starting it only writes the state and the date.

**Finish** on a book being read writes `status: completed` and `finished` (today). It does not complete the to-do; that stays yours, once the reflection is written. Dromos seals the book only when the four sections of the reflection have text.

## The Shop

The **Shop** shows your gold, your rewards and what Esdras offers. **Buy** asks first: the confirmation names what you buy, its price and the gold you will have left, and only its **Buy** spends gold. What costs more than your gold cannot be bought, and says how much is missing.

If the server did not answer a purchase, look at your last purchases before buying again.

### Your rewards

You decide what your gold buys. **New reward**, after your rewards, asks for a name, a price in whole gold and, if you want, notes. **Delete**, under the chosen reward, asks first; what you already bought stays in your purchases. A reward cannot be changed: to give it another price or name, delete it and add it again.

Both need a connection, and a key that can edit. If the server did not answer, try again: nothing is added twice.

### Esdras's offers

Esdras can offer you things in `<folder>/Shop.md` (`type: dromos-shop`), a table he writes and Dromos only reads:

| Column | What it holds |
|---|---|
| `id` | A short name of lowercase letters, digits and hyphens, never used again |
| `offer` | What is offered |
| `price` | Whole gold above 0 |
| `why` | Why he offers it; may be empty |
| `until` | The last day it is offered, a real date as `YYYY-MM-DD`, or empty |

The Shop shows the offers not bought yet whose last day is today or later. Dromos reads the first table with that header, by the names of its columns, so their order and the Table Editor's spacing do not matter. A row with a bad `id`, `price` or `until`, or with no offer, is skipped and the Shop names its line; with a repeated `id` the first row counts. Each offer is bought once.

### The purse

Every movement of gold is kept on the server, and the **Gold** tab of the Shop lists the last 20 of the last year, newest first: what each quest, streak, habit and level paid, what you bought, and what you took back. Without a connection it shows what this device last knew.

`<folder>/Purse.md` (`type: dromos-purse`) holds the purchases and the level bonuses, a table `| date | kind | what | gold | level | offer |`, when [the copy in the vault](frontmatter.md#copy-in-the-vault) is on.

## When Dromos talks to your server

Only when the tab opens, when you select **Sync**, when you open the Shop, when you do something, and when the connection comes back and something waits to be sent. Nothing runs on a timer, and there is no telemetry.

| Action | Requests |
|---|---|
| Opening the tab or selecting **Sync** | What waits is sent first. Then `GET /v1/state`, once for every screen, and `GET /v1/ledger` for the last year when the game has changed. When a level is new, or with the copy in the vault on, `GET /v1/purse`. `GET /v1/tasks?ids=…` for the linked quests that are not in the state |
| A skill or `Rules.md` differs from what the server knows | `PUT /v1/skills/<id>`, `PUT /v1/rules` |
| Playing, creating, changing or deleting a quest, a subtask or a habit | One write under `/v1/tasks` |
| **Send to your quests**, **Send again**, **Start reading** | `POST /v1/tasks` |
| **Link existing**, **Finish** | None: only the note is written |
| Opening the Shop | `GET /v1/state` and `GET /v1/purse` |
| **Buy**, once confirmed | `POST /v1/purchases` |
| Adding or deleting a reward | `POST /v1/rewards`, `DELETE /v1/rewards/<id>` |
| Choosing a title | `PUT /v1/title` |
| **Check** in the settings | `GET /v1/me` |

## The sync line

It sits at the foot of the character plaque, next to **Sync**. While all is well it is a quiet line ("Synced 3 min ago", "Syncing…"). It becomes a band when there is something to do:

| It says | What to do |
|---|---|
| Connect your server | Write the address, the user ID and the key in the settings |
| The server did not let Dromos in | Check the three of them, and select **Check** |
| Last known state · N ago (a band above the landscape; the line shows only **Sync**) | Check your connection, then select **Sync** |
| Too many requests to the server | Wait the time it shows, then select **Sync** |
| Could not sync with the server | Try again in a few minutes |

## Known limits

- With a key that can play but not edit, a changed quest waits and holds what you do after it. **Check** says what the key lacks.
- Dromos' day is America/Bogota's, whatever your device says. The server closes the days in the time zone your user was created with, so create it with that one.
