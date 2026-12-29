# FAQ

## Updating

### I updated and still see the old version

Close Obsidian completely and open it again, because an open window keeps the code it loaded.

If you use Obsidian Sync with community plugins, the new files can arrive a few seconds after the app has started. That window also holds the old code, and one more restart fixes it.

## XP and levels

### A quest gave XP to the character but not to a skill

Check these two things:

1. The skill is chosen in the quest's card, under **Skills it feeds**.
2. The skill was already unlocked the day before. Its XP counts from the day after it unlocks; until then, its to-dos count toward unlocking it.

### I forgot to mark a daily

Yesterday's can be marked until today ends, under **Left from yesterday**. An older day is closed.

### I marked something by mistake

Select its circle again, or **Undo** in the line that appears. It takes back the XP and the gold.

### I changed a number in `Rules.md` and old rows did not change

That is by design: a row keeps what it paid. A changed curve or rank level does recompute every level at the next sync.

## Notes

### The progress in my notes is old

Only the device with **Copy in the vault** on writes it, after each sync. The line under that setting says when the last copy was and whether it was whole.

### Copy in the vault does not turn on

The line under it says why. When your notes hold more progress than the game on your server, [import your history](habitica.md) first: the copy never writes over a progress the server does not have.

### I deleted `Character.md`

Dromos needs it for your name, and does not create it. Write it again [with its format](frontmatter.md#character); the next copy fills in the progress.

### A skill does not appear, or the Skills section names a note

If the section names it, the note could not be read, and it says why. If it says nothing, check that the note has `type: dromos-skill`, because any other note in the folder is ignored. See [the skill format](frontmatter.md#skill).

### My comments in the frontmatter disappeared

Obsidian rewrites the frontmatter when Dromos saves a note. Keep comments in the body.

## Several devices

### Can I use Dromos on several devices?

Yes. Install it on each one and connect each to your server, better with a key of its own. All of them show the same game. Turn **Copy in the vault** on in one only.

### `last_sync` did not change after a sync

It is written only by the device with **Copy in the vault** on, and only when something changed.

### A note written on one device does not reach another

Obsidian Sync runs only while the app is open on both ends. A briefing written on a computer reaches your phone once Obsidian has been open on that computer.

## The panel of Esdras

### It says "Esdras has not written today"

No briefing is dated today. On desktop, **Copy briefing command** copies `/dromos-briefing`; run it in OpenCode from your vault folder, then select **Sync**.

### The button is missing on my phone

That is by design: the command runs on a computer.

### The letter shows only its first lines

The panel opens folded so the quests stay in sight. Select **Read the letter** to unroll it, and **Fold the letter** at its end to roll it up.

### The wax seal comes back on another device

Each device remembers on its own which letter you opened, so a letter read on your computer is still new on your phone.

### A new briefing does not show

The panel reads the note when the tab opens and on **Sync**. Select **Sync**.

### The mission talks about old work

The briefing comes from your notes, so check the note it cites. Most often `phases` in the project note is out of date.

## Your server

### "Too many requests to the server"

Wait the time it shows, then select **Sync**.

### Some changes wait for my server

They were done without a connection and are kept on this device. They are sent when it comes back, or when you select **Sync**. If they do not go out with a connection, select **Check** in the settings: the key may lack a permission.

### A change was refused

The line says which quest and why. The most common cause is a day that closed before the change was sent.

### A campaign is stamped "Stalled"

No task of it was completed for the days in the setting (14 by default), or for its own `stale_after_days`. A campaign with no completed task counts from `created`.

## Time

### The day changes at the wrong hour

Dromos' day is America/Bogota's, whatever your device says. It does not read your time zone yet.
