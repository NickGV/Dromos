# Changelog

All notable changes to Dromos are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [2.0.0] - Unreleased

Dromos leaves Habitica. The tasks, the progress and the gold live on [a server of your own](docs/server.md), and quests are played from the tab.

**Before updating:** you need the server running, and your history moved to it. Sync every device with the version before this one, run the import, and then update them all and connect them. [Moving from Habitica](docs/habitica.md) has the steps. Your notes need no change.

### Added

- **Play your quests**: complete them and take them back from the list, tick their subtasks, score habits for and against, and mark yesterday's dailies until today ends. A line says what each one paid, with **Undo**.
- **Create and change quests** in a card: the title, the kind, the day or the days, the subtasks, the difficulty, the skills it feeds and the notes. They can be deleted too.
- **Everything works without a connection**: what you do shows at once, waits on the device and is sent once, in order, when the server answers. What the server refuses is dropped and told. Only buying, changing your rewards and sending a task from a note need a connection.
- **Your rewards are yours to write**: add them and delete them in the Shop.
- **Gold for what you do**: to-dos, dailies and streaks pay gold, and habits pay or cost it. The amounts can be changed in the new `gold` section of `Rules.md`.
- **Where your gold comes from**: a new tab of the Shop, **Gold**, lists its last movements, in and out.
- **Copy in the vault**: a setting, off by default and for one device only, that writes the ledger, the purse and the progress into your notes after each sync, for whoever reads them there. The ledger notes of before are never touched.
- **Check**, in the settings: asks the server whose key it is and what it can do.

### Changed

- **The game comes from the server**: the same level, skills, gold and title on every device, asked once for all the screens. The tab opens with what the device last heard, also without a connection.
- **The Shop** buys with the gold of your server. An offer is bought in one step, and a level bonus is paid by the server, once.
- **The title you choose** is kept on the server and not in `Character.md`.

### Removed

- Habitica: its settings, its requests, and the exception for rewards tagged `kairos`. The credentials an earlier version saved stay in `data.json`, unused, until a later version removes them.
- The commands **Rebuild state from ledger** and **Repair the ledger**: the server keeps the totals, and no device writes the old ledger notes any more.

## [0.37.0] - 2026-12-23

### Changed

- **The ledger is written per device**: each device now appends only to its own note, `<folder>/Ledger/YYYY-MM.<device>.md` (for example `2026-12.phone-k3x9.md`), and Dromos reads every note of the folder as one table. Before, several devices appended the same rows to one month note within minutes and Obsidian Sync merged the edits as text, leaving dates like `2026-12-099` and rows fused on one line. The device's name is made the first time it writes the ledger and stays on that device. The old `YYYY-MM.md` notes are still read and never written again. Levels do not change. Update every device together: an older version reads only the shared note, so it would not see what the others wrote and could add it again. [docs/frontmatter.md](docs/frontmatter.md#ledger) has the details.

### Added

- **Repair the ledger**: a command that finds the unreadable ledger lines that only hold copies of rows the ledger already reads (a date with an extra digit, or two rows fused on one line), shows how many would go from each note and how many unreadable lines stay, and removes them only when you confirm, checking again as it writes. A line goes only when every row in it has a readable twin: the same task, day, kind, skill, XP and source. A line that holds anything else, such as a streak bonus or an uncheck with no readable row of its own, stays for you to fix. It never touches a readable row. The window is in English and Spanish.

## [0.36.0] - 2026-12-17

### Changed

- **The letter waits until the tab has settled**: Esdras's letter is folded when the tab opens, and Obsidian no longer renders its text while the home is being drawn. The text is rendered the first time you unroll the letter, or once the tab has been open 3 seconds and nothing else is running, whichever comes first, so it is usually ready before you tap. Unrolling it looks the same.
- **The performance report finds Dromos**:
  - The slow frames of the first seconds split script time four ways: Dromos, Obsidian, other plugins and unnamed scripts. Dromos's code is now recognised wherever the WebView names it, so its time no longer shows as Obsidian's.
  - The report measures Dromos's own work in that window, the home's first render and each Markdown render, and adds it to the slow frame it falls in.
  - Each slow frame shows how much of it the main thread was blocked, and how long it was not.

## [0.35.0] - 2026-12-17

### Changed

- **A performance report that says what to fix**:
  - **Art:** the section lists the painting each scene showed since the plugin loaded: the file chosen for that screen, its box and the width it needs. It decodes only those, instead of every file of the art folder, which with the smaller copies is 106 images.
  - **Slow frames:** where the WebView supports it, each slow frame of the first seconds after the tab opens is split into script time (Dromos; Obsidian or unnamed; other plugins, never named), style and layout, and the rest. A slow frame no script blocked is reported as such.
  - **Startup:** each opening says how long Obsidian had been running and whether it was still starting.
- **The game sync asks Habitica sooner**: it sends its first request as soon as it finds `Character.md`, while it reads the rest of the vault, instead of after. On a slow start, when Obsidian is still loading and those reads take a second, the sync no longer waits for them before asking. Without `Character.md` it still sends nothing. If a vault read fails, the sync still stops with an error, and the answer Habitica sent is not used.

## [0.34.0] - 2026-12-17

### Changed

- **Fewer Habitica requests**: opening Dromos no longer asks Habitica for the same list two or three times. A list one sync reads is shared with the others for 5 seconds, so an open sends about 6 requests instead of 11. A linked to-do Habitica no longer has is remembered on each device and never looked up again. After Habitica says too many requests were sent, Dromos waits the time it asked for (60 seconds when it names none) before sending another.
- **Lighter home**: opening Dromos reads the week and the titles once, and reads the character and the figure again after the sync only when the sync wrote to the vault. The landscape, the stall and the portraits draw again only when what they show changes, and the clock stops while the Dromos tab is out of sight.
- **Paintings sized to the screen**: a scene painting can have smaller copies (`tools/art/variants/variants.py` writes them) and Dromos shows the smallest one that covers the scene on that screen, so a phone no longer decodes 17 MB per painting. The video of the theme that is not showing no longer downloads its painting as a poster.

## [0.33.0] - 2026-12-17

### Added

- **Performance report**: the command **Show performance report** measures how Dromos behaves on the device you run it on and shows a text report you can copy, to find out why something feels slow on a phone or a tablet. It reports the device, the last plugin loads, the time each screen took to load, the Habitica requests (path with ids replaced, status and duration), the frames of the first seconds after the tab opens, the vault reads, the memory and decode time of each painting, and whether `.webm` video plays. It makes no Habitica request, writes nothing to your vault and sends nothing anywhere; it never includes your token, user ID, or note titles and paths. The modal is in English and Spanish, the report in English.

## [0.32.0] - 2026-12-07

### Added

- **The painted portrait's lantern at night**: in the dark theme the lantern on your painted portrait glows, its glass lit warm with a soft halo, as the drawn bust's and the painted walker's do. Its light is `<folder>/Arte/portrait-<stage>-lamp`, which `tools/art` finds on each painting and writes beside the portrait; without it the painted lantern stays unlit, as in 0.31.0. [docs/own-art.md](docs/own-art.md#portrait-the-painted-portrait-on-the-plaque) has the details.
- **The painted raised hand**: on a painted portrait, the wax tablet and the scroll of the Law can be held up in your own painting of his hand, `<folder>/Arte/portrait-hand-cronista` and `portrait-hand-exegeta`, instead of the drawn hand and sleeve, the same at every stage. Without them the drawn hand stays, as in 0.31.0. [docs/own-art.md](docs/own-art.md#portrait-the-painted-portrait-on-the-plaque) has the guides and the prompts, and `tools/art` lays each painting in the hand's frame.

## [0.31.0] - 2026-12-07

### Added

- **The painted portrait**: the character's portrait on the plaque can be your own painting too: `<folder>/Arte/portrait-<stage>` for each of the twelve stages of life (WebP, PNG or JPG), so the plaque and the walker on the road show the same painted person. The stage card shows it as well, in its big portrait and in the road's twelve small niches. The skills' objects keep their spots on the painted bust, painted from the walker's `object-<skill>` files or drawn where there is none; in the dark theme the portrait takes the night's light, as the painted walker does. A stage without its painting keeps the drawn bust, and without any the plaque is as before. [docs/own-art.md](docs/own-art.md#portrait-the-painted-portrait-on-the-plaque) has the files, the guides and the prompts, and `tools/art` lays the paintings in the niche by their eyes.

## [0.30.2] - 2026-11-27

### Fixed

- **Headings**: the character's name on the plaque, the level-up title, the campaign and week report card titles on Home, and a book's or resource's card title took your theme's heading color, as the Library headings did before 0.30.1. They are now in Dromos's ink too, so every Dromos heading reads the same in any theme.

## [0.30.1] - 2026-11-27

### Fixed

- **Library headings**: the titles of a shelf's rows and the section headings of a book's or resource's card took your theme's heading color, which with some themes fell under the AA contrast on parchment. They are now in Dromos's ink, like every other title, at about 11:1 in the light theme and 14:1 in the dark one.

## [0.30.0] - 2026-11-26

### Changed

- **Paintings at night**: in the light theme, from 21:00 to 05:00, the Library's wall, desk, shelves and archive, a book's or resource's card over the desk, and the Shop's stall show your dark painting and its loop, as the landscape already turns to its night. The cards, plates, text and buttons keep the light theme, and by day and in the dark theme nothing changes. A scene with only a light painting keeps it at night, and under reduced motion no loop plays.

## [0.29.0] - 2026-11-26

### Changed

- **The painted card language**: below the landscape, everything is a thing of the same painted world. Every card, list and panel is a sheet of papyrus with fibres, a deckled and frayed edge and a soft shadow, instead of a box with a hairline border; today's quests, the campaigns on Path and a campaign's phases are ledger sheets with ruled rows. Buttons are papyrus tags in the serif, the primary one in ochre; pills become small capitals, with a stamp only on what asks for attention (a mission, today, overdue, the next task, a new letter); every progress bar is one ochre bar in a groove; tabs and quest filters are words underlined in ochre; and the character's plaque hangs from a rod, its stats an ink star with larger labels. The stages card, the titles card and the Shop's purchase confirmation unroll as a scroll; the Library's alcoves, the archive's pigeonholes and the Shop's wares are papyrus tiles, and the Shop's tabs are words on its counter. Every text, button, state and behaviour stays, with keyboard focus visible on each.
- **The app's ground**: under the landscape the view lies on the road's packed earth, in both themes and at every hour, and the painting's foot tears into it instead of ending on a line. It is drawn in CSS and costs nothing while the view scrolls.
- **The wooden signpost**: its planks are painted boards shaped as arrows pointing away from the post, which has a pointed cap; the current screen's plank stays burnt in (charred by day, lamplit at night), and every plank clears 3:1 against the landscape behind it at every hour. The screens' names hang under the landscape as a wooden sign of the same wood, and the gate's "Level 7" is a small board too.

## [0.28.0] - 2026-11-26

### Added

- **The painted landscape**: the landscape above every screen can be your own painting, in four paintings of the shepherd's day: `<folder>/Arte/landscape-dawn`, `landscape-light`, `landscape-dusk` and `landscape-dark` (WebP, PNG or JPG). The light theme shows the painting of the time of day, with the day painting standing in for a missing one, and the dark theme keeps its night with `landscape-dark` at every hour. Dromos still draws the gate with its level plaque, the walker on the road, the campfire, the signpost and your plaque over it, and under a painting it no longer draws the landscape or its animations. Each painting can have its own loop beside it (`landscape-<name>.webm`, or `.mp4`), which plays as in the Library. An offline scene still looks faded, and without the paintings every screen looks as before. [docs/own-art.md](docs/own-art.md#landscape-the-countryside-above-every-screen) has the layout guides and the prompts.
- **The painted walker**: over the painted landscape, the walker on the road can be your own painting: `<folder>/Arte/walker-<stage>` for each of the twelve stages of life and `object-<skill>` for each skill's object (WebP, PNG or JPG). He walks, bobs and breathes as before, takes the light of the hour (always night in the dark theme) and his lantern glows at night. A stage without its painting keeps the drawn walker, an object without its painting is drawn, and where the landscape is drawn the walker is too. [docs/own-art.md](docs/own-art.md#walker-the-painted-walker-on-the-road) has the files, the frames, the pose guides and the prompts.
- **Figures in the painting's light**: over the painted landscape, the walker, the gate and the campfire take the painting's light of the hour, at dawn, by day, at dusk and at night (always night in the dark theme): lit on the left and shaded on the right, with a fine line in a darker shade of their own colours instead of the dark outline, a softer shadow falling to the right, a wooden staff, and the lantern lit at night. Every stage, the skills' objects, the walk and the breathing work as before, and without the paintings the figures look as before.

### Fixed

- **The walker's hair and beard**: the counsellor's grey temples, the elder's thinning hair and grey beard, and the sage's white hair and beard are drawn whole. The last curve of each was cut short, so the browser dropped it and logged an error.

## [0.27.0] - 2026-11-26

### Changed

- **Esdras's letter** is now the papyrus of the reading desk, rolled at its top and its bottom on a rod with knobs, its sides deckled, with a larger portrait. Every word, button and behaviour stays.

### Added

- **Esdras's portrait** can be your own painting: `<folder>/Arte/esdras-light` and `esdras-dark` (WebP, PNG or JPG) fill the niche of his portrait in each theme, keeping its frame and the new letter's wax seal; a theme without one keeps the drawn scribe. Nothing on Home plays or moves because of it: a video beside the portrait is ignored. [docs/own-art.md](docs/own-art.md#esdras-esdrass-portrait-in-his-letter) has the prompts.

## [0.26.0] - 2026-11-25

### Added

- **Own art in the Shop**: the Shop's stall can show your own paintings too, `<folder>/Arte/shop-light` and `shop-dark` (WebP, PNG or JPG), with the loop beside each (`shop-<theme>.webm`) playing over it as in the Library. A painting replaces the drawn stall, merchant included, in its theme; the gold stays on its plaque over it, and an offline stall still looks faded. Without them the Shop looks as before. [docs/own-art.md](docs/own-art.md#shop-the-shops-stall) has the prompts.

## [0.25.0] - 2026-11-25

### Added

- **Scene videos**: a painted scene can play a short muted loop over its painting, from `<folder>/Arte/<scene>-<theme>.webm` (or `.mp4`) beside it. It plays only while you can see it, pauses when scrolled away, in another tab, in the other theme or with the window hidden, and never plays when your system asks to reduce motion; the painting shows whenever it cannot play. [docs/own-art.md](docs/own-art.md#videos) has prompts for making them.

## [0.24.0] - 2026-11-25

### Added

- **Own art**: the Library's wall, desk and shelves and the archive's room can show your own paintings, one for the light theme and one for the dark theme, from `<folder>/Arte/` in your vault (`wall-light`, `wall-dark`, `desk-light`, `desk-dark`, `shelf-light`, `shelf-dark`, `archive-light`, `archive-dark`; WebP, PNG or JPG). On a painted shelf, the row titles and each scroll's state sit on parchment. A painting replaces the scene's drawing in its theme; a theme without one keeps the drawing. Text and buttons stay on their parchment panels. The paintings are read when the Library opens and on **Sync**, and sync to your phone with the vault. [docs/own-art.md](docs/own-art.md) says how to make them.

### Changed

- **Library**: the books on the reading desk are papyrus scrolls unrolled on the desk, with deckled edges and a rolled end at each side, instead of cards with a scroll drawn inside. A book's or a resource's card opens as a scroll lying on the reading desk, over the desk's painting when you have one; its buttons stay below, on the plain panel.

## [0.23.0] - 2026-11-22

### Added

- **Link existing** (issue #11): beside **Send to Habitica**, a project task with no `habitica_id` can be linked to a to-do you already have in Habitica. Pick it from your open to-dos, filtered as you type; only its id is written into the note, and the task shows its state at once. Nothing is created or changed in Habitica. A to-do already linked to a task of any campaign is not offered. While a project task has no id, the campaign sync reads your open to-dos to offer them, which it already did whenever something was linked; opening the list sends no request.

## [0.22.2] - 2026-11-22

### Fixed

- **A to-do unchecked twice**: when a device that was out of date synced a to-do you had already unchecked, it wrote the uncheck again under its own day, and Dromos took the to-do's XP back twice. A to-do's change now counts once whatever day each device wrote it, for XP, skills, completions and the chronicle. The same goes for a to-do's completion written again under a new date.

## [0.22.1] - 2026-11-22

### Fixed

- **Repeated ledger rows**: when a device opened Obsidian on an out-of-date vault, Dromos could sync before Obsidian Sync brought the newer ledger, and the merge kept the same rows two or more times. Each time Dromos now writes to a month's ledger, it removes the rows that repeat an earlier one cell for cell and keeps the first copy. The copies never counted twice toward XP, and nothing else in the note changes.
- **Unchecking with repeated rows**: unchecking a daily whose completion and streak bonus had been copied by such a merge took the bonus back once per copy, which could lower your XP. Each sync now plans from the rows Dromos counts, so a completion or a bonus is taken back once.

## [0.22.0] - 2026-11-17

### Added

- **Your week** on home, between the reading desk and the chronicle: the last complete week, Monday to Sunday, from the notes Kairos (`type: kairos-day`) and Cheshbon (`type: cheshbon-spending-note`) leave in the vault (ADR-022). Folded to one row with the week in words and seven tiny bars, it opens in place on the phone (minutes in watched apps, the daily average, a bar per day, the days over a free limit) and the money (spent, income and net of the weekly note); the fold is remembered on this device. A line says when an app stopped writing. Dromos only reads those notes, by `type` and frontmatter alone, and the card is not drawn while neither app has written.

## [0.21.0] - 2026-11-13

### Added

- **Campaign dailies** (ADR-021): the habits of a campaign, and of an area beside the Library's desk, are now a section called **Dailies**. Each can say which weekdays it repeats on (`repeat: [mon, wed, fri]`; every day without it) and list its checklist items (`checklist`); **Send to Habitica** creates the daily on those days and with that checklist. Each row shows its days ("Mon · Wed · Fri" or "Every day") and how many items it has.
- **Deleted in Habitica**: a task or daily you delete by hand in Habitica now says so, with a **Send again** button that creates it again and replaces its `habitica_id` in the note. Dromos replaces the id only while the note still holds the one Habitica no longer has, and a to-do the ledger shows completed is never taken for deleted.

### Changed

- `days` of a habit is now optional, with no default: without it the daily is a routine, which shows its streak with no target and is never "built". Every note written before this release has `days`, so it reads as before.
- Every daily Dromos creates is sent with its schedule spelled out (weekly, every week, on its days), every day included.
- A sync now reads the linked dailies from Habitica's one list of dailies instead of looking each one up by id, so the 10 lookups of a sync are left for to-dos.

## [0.20.0] - 2026-11-12

### Added

- **Titles**: Esdras grants titles for big, rare feats (finishing your first campaign, ten books with their reflection, thirty days of a habit) in `Titles.md`, a table `| id | title | feat | granted | why |` that Dromos reads and never writes. Select the title on your plaque to see every title you earned, newest first, with the feat, the day and Esdras's reason, and choose which one the plaque shows: Dromos writes it into `title` of `Character.md`, and only a title of `Titles.md`. A new title shows once on each device as a line on the plaque with the wax seal, "Esdras granted you a title: …".

## [0.19.0] - 2026-11-12

### Added

- **The stages card**: select your character's portrait on the plaque to see your stage, what the next stage still asks (each requirement ticked or with what is missing, such as "level 2 of 3 · 248 XP to go") and the whole road of twelve stages.

### Fixed

- The close button of the cards (a book, a resource, the stages) is 44 px again, easy to tap on a phone: current Obsidian gave it a new class.

## [0.18.0] - 2026-11-12

### Added

- **Stages of life** (M11): your character grows over the years, from a young runner who knows nothing yet to a sage, through twelve stages. Each asks for a level, days on the road, earned skills and their ranks, finished campaigns and finished books, in order; the last one is more than ten years away at a steady pace. You can change what each stage asks in `Rules.md` (`stages`).
- **Your character's portrait** on the plaque, painted under an arch, with the level medallion on its corner: the same man as the walker on the path, at the same stage, and both carry an object for each of your three highest skills (an olive wreath for atleta, a scroll for lector, an inkhorn for escriba…).
- **Esdras's portrait** in his letter, a scribe with his reed pen, where the scroll icon was; a new letter still carries its ochre wax seal, now on the portrait's corner.

## [0.17.0] - 2026-11-11

### Added

- **The Shop** (M10), a sixth plank of the signpost, set in a merchant's stall of the era: the merchant at his counter, the market and the sky of the hour behind him, your Habitica gold on a coin plaque (shown only there). Your own Habitica rewards and the offers Esdras writes in `Shop.md` are drawn tiles (an object by price, from a basket of figs to a chest), locked with the gold they lack, under tabs for rewards, offers and last purchases; the chosen ware's detail holds **Buy**. Rewards tagged `kairos` in Habitica are left out: the Kairos app buys them itself. **Buy** asks for a confirmation (it opens on Cancel) and spends the gold in Habitica; an offer is created as a reward, bought and deleted again, and each offer is bought once.
- **A gold bonus for each new level**: `gold_per_level` (10, set it in `Rules.md`) times the level reached, added in Habitica once per level. If Habitica's answer is lost, the next sync reads your gold to tell whether it was paid, and never pays a level twice.
- **The purse**, `Purse.md`: a row for every purchase and every bonus; the Shop lists the last purchases.

### Changed

- The signpost has six planks, three on each side.
- Dromos now changes your gold in Habitica, only when you confirm a purchase and when your character reaches a new level ([what it sends](docs/habitica.md)).

## [0.16.0] - 2026-11-11

### Added

- **The Chronicle** (M9): your XP week by week, up to the last 12 weeks, the current week compared with the week before; select a week for its days, its XP by stat and its deeds. Open it with **View history** under the home chronicle. It reads the ledger only, with no extra request to Habitica.

## [0.15.0] - 2026-11-10

### Changed

- The home screen fits much more in one view. Campaign cards fold to one row (name, seal or task count, next step and a thin bar); selecting the row opens the road and **Open campaign**, and the cards you leave open are remembered on each device.
- The home reading desk shows one line per book (the Library keeps its drawn desk); the chronicle shows the three newest deeds, with **View more**; today's quests fold to four rows.
- The folded letter shows only its head line, the mission and its buttons; the closest skill moved inside the letter.
- The landscape is 320 px tall on most desktop panes instead of growing to 380 (300 px up to 960 px wide).

## [0.14.0] - 2026-11-10

### Added

- **The character plaque** on every screen, inside the landscape's bottom left corner (under it on narrow views): your level, name, title, XP, what changed since your last visit, the six stats as a radar with each tip's short name and number (STR 3), the four skills nearest to unlocking (each opens the Skills screen) and the sync line.
- A small reading desk on the home screen with the books you are reading; selecting one opens its card, as in the Library.
- The landscape comes alive: far mountains, a windmill, chimney smoke, grazing sheep, flowers and grass in the wind, butterflies by day, and fireflies and twinkling stars at night, all in slow, quiet loops. They hold still with reduced motion, while Habitica cannot be reached, and while the landscape is out of sight.
- The walker is redrawn as a pilgrim runner: a mantle, a satchel, sandals and a lantern on its staff.
- A shepherd leaning on his crook among his sheep, with a lion resting at peace beside them, on the far hill.

### Changed

- Every screen shows the whole landscape, so the walker and the gate are never cut; the header card of Campaigns, Skills and Library names only the screen.
- The home screen is in two columns: Esdras's letter and today's quests on the left; campaigns, the reading desk and the chronicle on the right. The character card and the row of skills left it for the plaque.

## [0.13.0] - 2026-11-10

### Added

- **The archive**, a room of the Library for the links you save to read, watch or listen to later: the `type: resource` notes with a `saved` date. A doorway in the reading room opens it, with how many are not processed yet. Pigeonholes by kind (articles, papers, videos, podcasts, pages, courses) filter the list, which shows what is still to read and watch, what is missing what it left you, and what is processed, sealed once `## Lo que me dejó` has text. Each row opens the link in the browser or the resource's card.
- The resource card shows the dates, what it is useful for and what it left you, read-only, with the seal. **Mark as read** (or watched, or listened to) writes only `finished` into the note; it sends nothing to Habitica and gives no XP.
- A resource whose link is a YouTube video plays it inside its card, drawn by Obsidian as it embeds a video in a note.
- With the core **Web viewer** plugin on and opening external links (desktop), a resource's link opens in an Obsidian tab; from the card, the card closes first so the page opens as a tab. Otherwise, and on Android, links open in the browser as before.

## [0.12.1] - 2026-11-09

### Fixed

- The link to the note in the notes of a task Dromos sends to Habitica can be opened: it is now a Markdown link, **Open in Obsidian**, because Habitica showed the bare `obsidian://` address as plain text, on the web and on Android. Tasks sent before keep the old text.

## [0.12.0] - 2026-11-09

### Added

- **Habits** in the Library, right after the reading desk: the habits an area note (`type: archeion`) declares, with the same schema as a campaign's, whose skill is `lector`, their own or else the area's. Each shows its Habitica streak over its target and, until it is sent, **Send to Habitica**, which creates its daily and writes only its `habitica_id` into the area note. Their streaks come with the campaigns' sync, so opening the Library sends no request.

### Fixed

- The Library no longer shows the book template, `Templates/book.md`, as a book to read with no shelf: notes in the `Templates` folder are never books or areas.

## [0.11.0] - 2026-11-09

### Added

- **Library**, a new screen on the signpost: a library of papyrus scrolls made from the `type: book` notes of your vault. The reading room shows the books you are reading on a desk and one alcove per `shelf`; an alcove opens its shelf, with its books in rows (reading, to read, finished); a scroll opens its card.
- The book card shows the title, author, shelf, state and dates, and the four parts of the reflection with what you wrote in each, read-only and rendered as the note; a link in it opens the note it points to. A finished book is sealed in clay once all four parts have text; until then it says "Reflection missing".
- **Start reading** on a book to read creates its reading to-do in Habitica, with the `skill/lector` tag and a checklist (finish reading, then the four parts of the reflection), and marks the book as being read. **Finish** marks it finished; the to-do stays yours to complete in Habitica. **Open the note** takes you to the note to write the reflection.

### Changed

- The signpost has a fifth plank, **Library**, and its planks now hang on both sides of the post.

## [0.10.1] - 2026-11-06

### Fixed

- On Android, the chevron that opens a mission's subtasks now shows: Obsidian's tablet layout gave the button enough padding to hide its icon, though tapping it worked.

## [0.10.0] - 2026-11-05

### Added

- A quest or a campaign task with 3 or more subtasks in Habitica reads as a mission: **Mission · 2/5** under its title shows how many are done. It pays no extra XP and does not move the campaign's progress. Its chevron lists the subtasks, each checked once done in Habitica.
- Filters above today's quests, **All · Missions · To-dos · Dailies**, show one kind at a time.
- Long lists fold: today's quests and each phase panel of a campaign show 6 rows and **View more (N)** for the rest, with finished rows folding first.

### Fixed

- With **Open Dromos on startup** on, reloading or updating the plugin no longer switches to the Dromos tab: the view opens only when Obsidian starts.

## [0.9.0] - 2026-11-05

### Added

- **Open Dromos on startup**, off by default: when on, Obsidian shows the Dromos view each time it opens, even if you closed the tab or Sync brought the layout of another device.

## [0.8.1] - 2026-11-04

### Fixed

- A Habitica user ID or token with a character no ID or token has (a space, a line break, an accent, or an invisible character a paste can leave) shows **Invalid token** at once, and Dromos sends nothing to Habitica with it. A line break or an invisible character used to show **Offline**.

## [0.8.0] - 2026-11-03

### Added

- **The world reacts.** The sky of the landscape follows your device's clock: dawn from 05:00 and dusk from 18:00 warm the horizon and lower the sun, the day runs from 08:00, and from 21:00 a light theme turns to a deep-blue night with the moon, darker hills and a moonlit gate (a dark theme keeps its night, a little warmer at dawn and dusk). It turns over two seconds, or at once with reduced motion. When every daily is done ("Day complete"), a small campfire burns beside the path; its flame flickers, or holds still with reduced motion. What is drawn over the landscape keeps its contrast at every hour: the signpost's focus ring now has a paper band on each side, and its planks a darker wood edge, 3.5:1 or more against the hills.
- **Chronicle of deeds.** Under the skills, the last five deeds of your ledger as a journal, newest first: "Yesterday · Read 20 pages · Reader +10 XP". Each deed is one completion of a Habitica task with every skill it fed; a task without skill reads "+10 XP", a streak bonus "Streak bonus · +5 XP", and something undone in Habitica "Undone · Read 20 pages · −10 XP". It reads the ledger rows the game sync already reads, sends no request and writes nothing, and shows nothing until there is a deed.
- **Since your last visit.** When the view opens and the game sync settles, the XP bar fills from where it stood the last time this device showed it, and a line under it says what changed: "+45 XP since yesterday · Reader +15 · 2 quests" (up to three skills that rose, then "and N more"; a revert reads as "−10 XP" or "−1 quest"). Nothing shows on a device's first visit or when nothing changed; across a level the ceremony runs and the line shows without the bar filling slowly. The line stays until the view opens again, and a screen reader hears it once. With reduced motion the bar shows its value at once. Each device keeps what it last showed in Obsidian's local storage, never in a note or `data.json`.
- **The walker advances.** The walker stands on the path as far as your character is through the level, smaller as it nears a gate at the path's far end marked with the next level. When your XP rises it walks there in about a second, with a small step; at a level-up it reaches the gate during the ceremony and then starts on the new level. With reduced motion it moves at once. Below about 690 px the landscape is framed a little further left, so the gate's plaque stays clear of the signpost.
- **A level-up ceremony.** When your character levels up, the XP bar fills, the level medallion turns ochre, a ribbon with the new level unfurls over the landscape, and a panel under the card lists what your skills did in that sync. Skill level-ups and unlocks alone open the panel without the ribbon. With reduced motion, everything shows at once. It replaces the ribbon in the character card.
- **Today's quests show what they pay.** Each quest lists its kind, the skills it feeds and the XP the ledger writes for it, beside Today or Overdue. The panel is headed by how many dailies are done and the XP still to earn, or "Day complete".
- **The letter of Esdras folds.** The panel opens folded on every visit: "Letter from Esdras · today" or "Last letter · 2 Nov", the mission cut at two lines, the closest skill with what it asks, and two lines of the text. **Read the letter · N min** unrolls the rest, and **Fold the letter** at its end rolls it up and takes the keyboard focus back to the top. A letter not opened yet on this device carries an ochre wax seal and "New letter"; this device remembers it in Obsidian's local storage, never in a note or `data.json`. With reduced motion it opens and folds at once. On phones the seal sits beside the top line.
- **Three screens and a signpost.** A signpost of wooden planks in the landscape leads to the screens of the view: **Path** (home), **Campaigns** and **Skills**, and **Settings**, which opens the Dromos settings tab. Campaigns and Skills open with a card naming the screen and your character, level and XP. Changing screen takes you back to the top and moves the keyboard focus to the screen's title.

### Changed

- **The signpost keeps its four planks** in the same order on every screen, Path, Campaigns, Skills and Settings, and burns the current screen's plank into the wood instead of leaving it out, so a plank never moves under your finger. On the shorter landscape of the Campaigns and Skills screens the planks are a little smaller, so all four fit.
- **Wording.** The road of a campaign is now **The route** ("La ruta"), so **Path** names the home screen only. A quiet line under today's quests says "Complete quests in Habitica · Dromos picks them up on sync". Skill dates use the short date of the campaigns: "Earned on 20 Oct", and "+15 XP · 2 Nov" in the recent entries.
- **On phones** the Campaigns and Skills screens open under the same 220 px landscape as home, so the signpost's four planks keep 44 px targets.
- **While offline** the sync line shows only **Sync**: the band above the landscape already says it.
- **On phones** the character's title and level no longer break mid-phrase: the small caps are tracked a little tighter, so "Apprentice scribe · level 5" fits on one line, and where a title does not fit the level goes under it, without a stray dot.
- **The landscape of the design** now heads the whole view instead of the character card: a sky with a sun and drifting clouds, birds, cypresses, a tree and a village, three hills and the path, and the walker with a staff and an ochre belt. In a dark theme it is a night with a moon, stars, lit windows and a lamp. It is lower on phones and on the Campaigns and Skills screens, and the clouds hold still with reduced motion. The character card overlaps its foot.
- **Parchment.** Dromos now draws its own surfaces instead of the theme's: parchment panels with a paper grain and an umber hairline, linen buttons, and titles in EB Garamond, a font that now ships inside the plugin, with its license. Dark themes get a night parchment of the same hues. Every text keeps a contrast of 4.5:1 or more.
- **The character card after the design**: a medallion with the level, the name in a large serif, title and level in small caps, a hatched XP bar that says how much XP the next level is away, and the six stats drawn as six pips (a number above six).
- **The panel of Esdras is a scroll**, rolled at its top and bottom, with the text of the day in a large serif and the signature beside **Copy briefing command**.
- **Compact campaign cards on the home screen**: the name, the stalled seal or the tasks done, a road with a segment per task and a gate between phases, and the next step. A card opens the Campaigns screen, where the tasks, the habits and **Send to Habitica** are. A campaign with tasks Habitica no longer has says so in one line.
- **Skills on the home screen** are one row of ring medallions; the ring is the progress, and a medallion opens the Skills screen on its skill. A skill icon written as an icon name, such as `book-open`, is drawn with Obsidian's icons.
- **The Campaigns screen after the design**: a tab per campaign, and for the one shown its kind, name and deadline, the stalled seal, a hatched bar of all its tasks with the next step, **The path** with a flag per phase, and **Tasks by phase**, each task with its state (Done, Next, Pending, Not linked or Not found in Habitica) and **Send to Habitica** where it can be sent. **Open note** opens the campaign's note. Changing tab sends no request.
- **The Skills screen after the design**: a grid of every medallion, earned first, and the detail of the one selected: level and rank or Locked, the stat it feeds, the bar to the next level or the requirements, what counts, and the recent entries of the ledger ("today", "yesterday", "N days ago"; a revert shows its XP with a minus sign).
- **Copy briefing command** sits beside **Read the letter** when the letter is old or missing, and at the end of today's letter.
- **Offline**: a band above the landscape says "Last known state · N ago" and the landscape loses its color; the sync line stays quiet. Other sync failures keep their band in the character card.

### Fixed

- Links in the briefing kept Obsidian's purple, 3.53:1 on the parchment; they are now ochre ink and underlined, 4.9:1 or more, and inline code is a chip of the paper.
- The mission's why showed Esdras's backticks as they were; text in backticks is now code.
- The briefing's text and mission stop at a reading width of about 36em on wide panes.

## [0.7.0] - 2026-11-03

### Changed

- **A warm palette of its own.** Dromos now has its colors, from its visual design, over the theme's surfaces and text: ochre for XP, levels and progress, clay for the stalled seal, olive for a built habit, umber for rules and outlines. Section titles are serif small caps between two short rules, and every title uses a serif your device already has. Light and dark themes both get their own values.
- **A landscape** heads the character card: hills, two cypresses and a robed figure under a pale sky, and a starry night with a lamp in the dark theme. It is drawn with the palette, so it follows the theme.
- **The character comes first.** The sync status and the **Sync** button moved to the foot of the character card, as a quiet line while all is well and a band only when there is something to do. A level-up is a ribbon under the name instead of a banner above the card. On phones the six stats stay three per row, so the card is shorter.
- **Calmer campaigns.** A stalled campaign is marked by its clay seal only, without a red border or bar. The phases are drawn as a road, one stretch per phase. The next step is in italics, the campaigns sit as rows instead of cards inside a card, and the name is underlined because it opens the note. A task or habit that can be sent shows only **Send to Habitica**, without a "Not linked" label beside it.
- **Skills as medallions.** Every skill is a medallion: earned in ochre with its level and rank, locked as a grey silhouette with a lock and the requirement closest to done. Choosing one opens its card.
- On wide panes, today's quests and the campaigns sit side by side.
- **Ask for a briefing** is now **Copy briefing command**, which is what it does. The settings say where Habitica shows the user ID and the token, the phone keyboard no longer capitalizes or corrects them, and the days of the stalled threshold get a number pad.

### Fixed

- Screen readers heard the sync status again every minute, because its "N min ago" changed while the view was open. Now they hear a change of status only.
- The campaign name lost its keyboard focus ring, and on phones its touch area was smaller than a button's.
- Text that fell under the WCAG AA contrast ratio in Obsidian's default themes now reaches it: the Dailies and To-dos headings, a briefing of another day, locked skills, warnings, and the Overdue and Stalled labels. Nothing is dimmed with transparency anymore.
- "Synced 185 min ago" now reads "Synced 3 h ago", and days after a day.
- The task and skill toggles are touch-sized on phones.
- The view declares its language, so a screen reader reads the Spanish interface with a Spanish voice.
- Headings nest: skill names sit under Earned and To unlock, and the panel of Esdras has a heading.
- Sync and Send to Habitica keep keyboard focus while they work.
- With reduced motion, the spinner holds still.

## [0.6.1] - 2026-11-02

### Added

- `docs/`: installation, Habitica, the format of each note and an FAQ.

### Changed

- Pushing a version tag now publishes the release, with no draft to publish by hand. A tag that is not the version in `manifest.json`, or that fails the tests, the lint or the build, publishes nothing.

### Fixed

- The ledger reader used a regular expression iOS below 16.4 cannot parse, so the plugin would not load there.

## [0.6.0] - 2026-11-02

### Added

- **Panel of Esdras.** The view shows `<folder>/Briefing.md` under the character card: the mission of the day, the skill closest to unlocking with what it still asks, and the text rendered as a note, with links you can follow. A briefing of another day stays visible, dimmed, under "Esdras has not written today". Dromos only reads this note.
- **Ask for a briefing**, on desktop: copies the command `/dromos-briefing` to the clipboard, to run in OpenCode from your vault folder. Dromos itself runs nothing.

### Known limits

- The note is read when the view opens and on **Sync**, so a briefing that arrives while the view is open shows on the next **Sync**.

## [0.5.0] - 2026-11-01

### Added

- **`Rules.md`.** The XP table, the streak bonus, both level curves and the rank levels can now be set in `<folder>/Rules.md`. A missing field keeps its default; a value that cannot work keeps its default and is named in the Skills section, as is a field Dromos does not know or a frontmatter it cannot read. New XP values price new rows only, and a changed curve or rank level recomputes every level.
- **Rebuild state from ledger** command: recomputes `Character.md` and the skill notes from the ledger, without Habitica and without adding rows, and creates `Character.md` again if it is missing.
- A toast when a skill unlocks, next to the banner.

### Known limits

- A rebuild cannot recover what only a deleted note held: the `name` and `title` of `Character.md`, and the day a skill unlocked. A skill note created again counts XP only from its new unlock, and a `game_start` created again is the oldest day in the ledger, later than the real start if that first day left no row.
- A rebuild with no sync yet in the session shows habit progress as 0 until the next sync. It changes no unlock.

## [0.4.0] - 2026-11-01

### Added

- **Skills.** Sixteen skills, all locked at the start and earned through quests, campaigns, habit streaks and, for some, something you confirm by hand. Each has a description, five ranks (levels 1, 5, 10, 15 and 20), its own level and XP bar, and shows what it still asks for. They live as notes in `<folder>/Skills/`; an unlock is permanent and a skill earns XP from the day after it unlocks.
- **XP and the ledger.** Completed Habitica to-dos and dailies earn XP by priority (a daily streak earns a bonus every 7 days); unchecking a task takes it back. Every change is a row in `<folder>/Ledger/YYYY-MM.md`, which is only ever appended to. Dromos counts only from the day of its first sync, so past completions never become progress.
- **Six stats.** The character now has fuerza, vitalidad, inteligencia, sabiduría, espíritu and disciplina, each showing the level that the XP of the unlocked skills that feed it would have on the skill curve (disciplina also counts the dailies that carry no skill), so a stat of 3 and a skill of level 3 mean the same. A `Character.md` written with the old four stats still reads.
- **Level-up banner** for a new character level, a new skill level or rank, and a skill unlock.
- **Campaign habits.** A project can list `habits` with a target number of days; each can be sent to Habitica as a daily and shows its streak over the target. The streak is Habitica's, so a missed day starts it again.
- **Send to Habitica** puts the `skill/<id>` tags of the task or habit on what it creates, and creates the tags that do not exist.

### Changed

- Dromos now writes the derived fields of `Character.md` and of the skill notes, and appends to the ledger; `name`, `title` and the rest of those notes stay yours. Obsidian rewrites the frontmatter of those notes when Dromos saves them, so comments inside the YAML may be lost.
- Opening the view or selecting **Sync** now makes about eight Habitica requests instead of four.
- `skill` in a campaign or a task accepts a single id or a list.

### Known limits

- A daily counts for XP only if Dromos sees it completed the day it was done; open the view that day. Its streak still counts for habits and unlocks.
- A daily that Habitica still shows as done after your local midnight, because its day has not rolled over yet, can be counted again for the new day.
- A ledger row you damage by hand is listed as unreadable; Dromos cannot know what it said, so it may add that transition again. A row repeated exactly is counted once.

## [0.3.0] - 2026-10-31

### Added

- Interface language setting: English by default, Español optional. It switches the open view at once and changes only Dromos' own text, never your notes or the keys of `Character.md`.

### Changed

- The interface is now in English by default. Users who want the previous Spanish copy choose **Español** under Settings → Dromos → Language; the Spanish text is exactly what 0.2.0 showed.

## [0.2.0] - 2026-10-31

### Changed

- The `x-client` header now carries the tool author's Habitica user ID, as Habitica's API usage guidelines require, instead of the ID of whoever runs the plugin.

### Added

- Campaigns: every active project (the `README.md` of a folder under `02 - Projects/`) and research (a note under `03 - Areas/<area>/Estudio/`) shows as a card with its kind, open phase, progress bar, next step and folded task list, ordered by `priority`. Progress of project tasks comes from Habitica; a research counts its completed phases.
- **Detenida** stamp for an active campaign with no completed task in 14 days; new setting "Días para marcar una campaña como detenida" and a per-campaign `stale_after_days`.
- **Enviar a Habitica** on a project task without a `habitica_id`: creates the to-do once and writes its id back into the note.
- A warning on a task whose Habitica to-do no longer exists; a notice when Habitica's progress could not be refreshed, with the last known progress kept for the session.

## [0.1.0] - 2026-10-30

### Added

- Character card read from `<folder>/Character.md`: name, title, level and XP bar derived from `total_xp`, and the four stats; an empty state names the expected path when the note is missing.
- Today's quests from Habitica: dailies due today (completed ones struck through), then overdue and due-today to-dos, then undated to-dos.
- Status band ("Sincronizado hace N min", "Sin conexión", "Token inválido" and others) and a manual **Sincronizar** button; the quests sync once when the view opens and on the button, never on a timer.
- Settings tab with the Habitica user ID, the Habitica API token (masked, stored only in the plugin's `data.json`) and the Dromos folder.
- Habitica API v3 client over `requestUrl` with typed errors for unauthorized, rate-limited, offline and unknown failures. A request that takes longer than 15 seconds counts as offline, so the band never stays on "Sincronizando…".

### Fixed

- An absurdly large `total_xp` in `Character.md` no longer freezes Obsidian: the level curve clamps totals to `Number.MAX_SAFE_INTEGER`.

### Changed

- The view's styles use Obsidian theme variables instead of a fixed palette, so it follows light and dark themes, and adapts to phone width.

## [0.0.1] - 2026-10-28

### Added

- Plugin scaffold from the official Obsidian sample plugin: esbuild, TypeScript strict, eslint with Obsidian rules, release workflow on tags.
- React 18 view `Dromos` (`ItemView`) opened from a ribbon icon and the `Dromos: Open` command, mounted in a main tab.
- Hexagonal folder layout (`domain`, `application`, `ports`, `adapters`, `ui`).
- Domain `LevelCurve` with the character and skill curves, covered by Vitest.
- Warm palette exposed as CSS custom properties on the view root.
- `npm run install:local` to copy the build into a local vault.
