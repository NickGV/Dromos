# M14 H6: rehearsal and cutover

Objective: move the game from Habitica to `dromos-api` in one day, after having done it once with a user of rehearsal. Master document: `odd/tasks/m14-own-backend.md`, specs S20, S25 and S26.
Delivery: nothing here is done without Nick: pushing, the production deploy, any device and any credential are his, one by one. Vault notes are written by Esdras, when Nick asks there.

## Specs

Quoted text is Nick's or an accepted decision of the master document. What says (assumption) was decided here and can be changed.

- **S1 One day.** "Se trabaja en la rama `develop` de Dromos, Kairos y Cheshbon, y el cambio se hace en un solo día". The three applications change the same day; none talks to Habitica after it.
- **S2 Rehearsed.** The same import, with the real account, is first written for a user that is not Nick's, and played with a vault that is not the real one.
- **S3 The same game.** "After importing, the level and the XP per skill that the server computes equal what `Character.md` shows that day." The gold is the one of Habitica, rounded down. The number of open to-dos and dailies is the one Habitica shows.
- **S4 The way back.** For 14 days the Habitica account is not touched, and the notes of before the server are not written.
  - Dromos goes back by installing 0.37.0. What was done on the server since the cutover is not in Habitica.
  - Kairos does not go back: its database moves to version 20, and an older Kairos cannot open it. If the server fails, no time can be bought and the blocks stay; the scores wait in the queue.
- **S5 A copy that is proven.** No real data is written in production before the daily backup has run once in green, and its passphrase is kept outside GitHub.
- **S6 The importer is Nick's.** Only Nick runs it, with his credentials of Habitica in his own terminal.

## Before the day

| Task | Who | What | Status |
|---|---|---|---|
| T6.1 | Nick | See what the import would do with the real account, without writing (commands in `README.md` of `dromos-api`, "Importing from Habitica") | done: clean, with one fault of the importer fixed (L6, L7); the counts are those of Habitica (L11) |
| T6.2 | with Nick's go-ahead, step by step | `dromos-api` ready for production (T1.6 of `h1-server-base.md`): push `main`; the two secrets of the backup, created by Nick; one green run; a separate database for previews; a limit by address at the edge; the production deploy | done (L2 to L5, L13); the daily backup ran on its own (L20) |
| T6.3 | Nick, on the Omarchy machine | The signing key of Kairos: `HANDOFF.md` of Kairos, "Firma del APK". Without it the phone cannot be updated over the app of today. Not needed if Kairos is reinstalled with its data (L16) | replaced by L16; the key stays as the other way |
| T6.4 | with Nick | The rehearsal, below | done (L8 to L15) |
| T6.5 | with Nick | The cutover, below | done 2026-12-31 to 2027-01-02 (L23); the 14 days of backups run until 2027-01-14 |

## The rehearsal

1. Create a user for it, and import into it with `--write`.
2. Compare level, XP per skill, gold, and the count of open to-dos and dailies (S3).
3. Install the plugin of `develop` in a copy of the vault, never in the real one, and connect it. Complete and undo a quest, with and without a connection; buy; add and delete a reward; turn on the copy in the vault and look at the notes it writes, which no test has played on a real device.
4. Do the same on a phone, with the copy of the vault.
5. Connect an agent to `/mcp` with its own key, and create and complete a task.
6. Revoke the keys of the rehearsal. Its user stays apart and is never the one of the cutover.

## The day

1. **Close what is open.** Kairos: no purchase waiting for an answer, and a backup made from the application. Habitica: mark the dailies of yesterday that were done, which the import cannot bring later. Dromos 0.37.0: open it on the 4 devices, sync, and let the vault finish syncing; one that is on an older version is updated first, so that it writes its own ledger.
2. **Import.** Create Nick's user in production, with the commands pointed at it as the README of `dromos-api` says in "Databases"; run the import without writing; solve every problem; run it with `--write`.
3. **Compare** as in the rehearsal. If something differs, stop here: nothing has changed for any application.
4. **Keys.** One for each device and application, with the permissions it needs: `read`, `play` and `edit` for Dromos, Kairos and Esdras; none has `admin`.
5. **Dromos.** `develop` into `main`, the tag `2.0.0`, BRAT on the 4 devices, and the account in the settings. The copy in the vault is turned on in one of them.
6. **Kairos.** Version 2.0.0 (versionCode 9), ready on `develop`. It is reinstalled with its data, by "Camino A" of "Firma del APK" in the `HANDOFF.md` of Kairos, and only with Nick's word on that day, since it uninstalls. The permissions of Android are granted again and the account is saved at once: the variant on the phone is the debug one, and until it has an account its purchases go to a fake that gives time for no gold. The first score and the first purchase are looked at in the purse. **The tablet too** (L19): the same version and the same key, so the same way. It keeps no score rule and no Obsidian folder: with them, the two would score the same day twice and write the same note. Its auto-start has to be allowed in the settings of Android.
7. **Esdras.** The MCP configuration and the `study-research` skill, written by Esdras.
8. **From here** nothing is played in Habitica. The daily backup is looked at every day for 14 days; then H7.

## The day, from another computer

Set for the night of 2026-12-30, on a computer that is not the one where this was prepared (L22). It is "The day" with its commands. An agent that helps reads this section whole before the first one: it does not have the memory of the sessions before.

**Rules**

- Nick says yes before each of these, one yes for one step: `--write`, the push of `main` with its tag, and installing or uninstalling on each device.
- Nick alone types the credentials of Habitica and makes the keys, in a terminal of their own. No key, token or password goes into a chat, a note or a commit.
- The commits are of NickGV, with no attribution line: look at `git config user.name` and `user.email` in each clone first.
- The vault is only read. On a device, always `adb -s <serial>`, and never `connectedAndroidTest`.
- Nothing is played between A and F: no task completed, nothing bought.
- C ends before midnight, or it is left for another day: on the day of the import, the dailies of the day before cannot be marked any more (E14 of `h2-engine.md`).

**Where it can stop**

- Before the `--write` of C: nothing has changed.
- After it and before E: no application uses it yet. Another day it is done again with a new user, since Habitica goes on.
- After E: Dromos goes back by installing 0.37.0 (S4).
- After F: Kairos does not go back. That is why it goes last.

### A. Prepare (changes nothing)

1. The code, with Node 24. If there are clones of before, use them after `git fetch` and a look at `git status`.

   ```bash
   mkdir -p ~/m14 && cd ~/m14
   git clone https://github.com/NickGV/dromos-api.git
   git clone -b develop https://github.com/NickGV/Dromos.git
   git clone -b develop https://github.com/NickGV/kairos.git
   npm ci --prefix dromos-api && npm ci --prefix Dromos
   ```

2. Vercel, with the personal account: `npm i -g vercel`, `vercel login`, and `vercel whoami` says `nickgv`.
3. The short way to production, in the terminal of C and D. It has to be an empty folder:

   ```bash
   cd "$(mktemp -d)"
   prod() { vercel env run -p dromos-api --scope nickgvs-projects -e production -- npm --prefix ~/m14/dromos-api run -s "$@"; }
   prod admin -- list-keys 00000000-0000-0000-0000-000000000000
   ```

   **Expected result:** "There is no such user".

4. The key that signs Kairos: `keytool -list -v -keystore ~/.android/debug.keystore -storepass android | grep SHA256`. If it is `07:45:27:DA…A7:5D:D2:4F` (whole in the `HANDOFF.md` of Kairos), F is Camino B, with nothing to uninstall. If not, Camino A.
5. Build Kairos: `./gradlew :app:assembleDebug` in `~/m14/kairos`. `gradle.properties` has the paths of the JDK of the Omarchy machine.

### B. Close what is open (Nick)

1. Habitica: open it, start the day if it asks, and mark the dailies of yesterday and of today that were done.
2. Kairos, on the phone and on the tablet: no purchase waiting for an answer, and a backup made from the application.
3. Dromos 0.37.0 on the 4 devices: open, **Sync**, and wait for the vault to finish syncing. One on an older version is updated first.
4. Write down what Dromos shows: the level, the XP and each skill; and the gold of Habitica.

### C. Import (Nick)

```bash
prod admin -- create-user America/Bogota        # prints: User <id>
export HABITICA_USER_ID=<user id of Habitica>
read -rs HABITICA_API_TOKEN && export HABITICA_API_TOKEN
prod import -- <id> ~/Documents/logos/Dromos    # writes nothing
```

A `Problem` is solved before going on, and every `Warning` is read. In the rehearsal there were 4 rewards, and those of Kairos were left out. Then the same command with `--write`, which ends in "Written".

Compare with B4: the level, the XP of each skill, the gold rounded down, and the open to-dos and dailies of Habitica. **If something differs, stop here.** Then `unset HABITICA_API_TOKEN`.

With the data inside, one backup by hand: `gh workflow run backup.yml -R NickGV/dromos-api`, and it has to end in green.

### D. Keys (Nick)

One for each device and application: `prod admin -- create-key <id> <name> read,play,edit`. Each is shown once: straight to the password manager.

- Dromos, four: `dromos-desktop`, `dromos-phone`, `dromos-tablet` and one for the fourth device.
- Kairos, two: `kairos-phone` and `kairos-tablet`.
- Esdras, one: `esdras`.

### E. Dromos 2.0.0

1. On `develop`: in `CHANGELOG.md`, the date in place of "Unreleased", as `chore(release): 2.0.0`. The version is already in the files.
2. `git switch main && git pull --ff-only && git merge --no-ff develop`, then `npm test && npm run lint && npm run build`.
3. With Nick's yes: `git push origin develop main`, `git tag 2.0.0 && git push origin 2.0.0`. The tag publishes: wait for "Release Obsidian plugin" in green.
4. On each device: update Dromos from BRAT and see 2.0.0 in the list of plugins; then in the settings of Dromos the address `https://dromos-api.vercel.app`, the user id and the key of that device, and **Check**.
5. On one of them only, turn on **Copy in the vault**.
6. Try one: complete a quest, look at what it paid, and **Undo**.

### F. Kairos 2.0.0

The phone first, then the tablet, each with Nick's yes.

1. Copy the data out and check the copy: steps 2 and 3 of Camino A, also with Camino B.
2. Camino B: `adb -s <serial> install -r app/build/outputs/apk/debug/app-debug.apk`. Camino A: steps 4 and 5.
3. At once, in **Cuenta de tu servidor**: the address, the user id and its key, and **Guardar y verificar**. Until then its purchases are pretended.
4. The protection runs: `adb -s <serial> shell dumpsys activity services com.nickgv.kairos | grep isForeground=true`.
5. On the phone: one purchase, and it shows in the **Gold** tab of the Shop. On the tablet: no score rule and no Obsidian folder, and auto-start allowed in the settings of Android.

### G. After

- Esdras is connected in its own session (T5.3). It can be another day; until then it does not write in Habitica.
- Nothing is played in Habitica from here. Its account is not deleted.
- What happened goes in the log below, and the backup is looked at every day for 14 days: `gh api 'repos/NickGV/dromos-api/actions/runs?event=schedule' --jq '.workflow_runs[]|[.conclusion,.created_at]|join(" ")'`.

## Log

- **L1 (2026-12-29), written.** Gathered from the master document, the operating guide of `dromos-api`, `HANDOFF.md` of Kairos and what H3, H4 and H5 left for this milestone. Nothing of it has been done.
- **L2 (2026-12-29), pushed.** Nick: "ok ya tienes permisos  sube dromos-api y kairos tambien porfavor". `main` of `dromos-api` (`a95aae8`) and `develop` of Kairos (`4d736db`) are on GitHub, both private; `main` of Kairos did not move. Checked before: no secret in the commits, every commit by NickGV, and Vercel is not linked to GitHub, so a push deploys nothing. The daily backup ends in red until its two secrets exist. Dromos was not asked for and is not pushed.
- **L3 (2026-12-29), the first backup.** Nick created the two secrets. The first run (52611549073) saved the database, encrypted it, restored it into an empty one and found its 13 tables as they were saved. It holds only test data so far. Still to be seen by Nick, for S5: that the passphrase kept outside GitHub opens a copy.
- **L4 (2026-12-29), production answers, two steps are not applied.** Nick: "si dale porfvaor", to separating the preview database, limiting by address and deploying to production.
  - Deployed `a95aae8` to `https://dromos-api.vercel.app`, public. From outside: `/health` and `/health/db` 200, an unknown route 404, `/v1` and `/mcp` 401 without a key and with an invented one, plain HTTP redirected to HTTPS. The address of the single deployment asks for the Vercel login.
  - The deploy went out before the other two steps, not after them as planned. Only test data is in that database, and its two keys are revoked.
  - Not applied: the Vercel CLI asks for the approval of a person, naming the effect, to disconnect `dromos-db` (it is still shared by production, preview and development) and to publish the firewall rule (300 requests a minute by address, saved as a draft).
  - `dromos-db-preview` (Neon, free plan) exists and is empty and not connected to the project.
- **L5 (2026-12-29), `dromos-api` is ready for production.** Nick approved the two changes by name: "si dale".
  - `dromos-db` serves production only, and `dromos-db-preview` the previews, development and the rehearsal. A key of the test database answers 200 on the preview and 401 on production.
  - The limit by address is live: of 330 requests in 4 s, 35 were refused, and it answers again after a minute.
  - The local `.env.local` still holds the database of production until Nick runs `vercel env pull .env.local`: my rules do not let me write that file.
- **L6 (2026-12-29), the first dry run (T6.1).** Nick ran the import against the test database, without writing: no problems, no warnings, and the same XP, level and rows as the notes. It brought 50 rewards, with the ones Kairos made for itself among them, against S11 of `m14-h3-plugin.md`: fixed in `dromos-api` (L20 of `h2-engine.md`). To repeat, and Nick checks the number of rewards.
- **L7 (2026-12-29), the second dry run.** After the fix: 4 rewards and 46 of Kairos left out, the 50 of before; every other number the same, no problems and no warnings. The user it ran for exists only in the test database, so the rehearsal cannot write in production.
- **L8 (2026-12-29), the rehearsal starts.** Nick wrote the import in the test database: "Written".
  - Compared through the API with the notes: XP 1785, level 5, the six stats and the XP and level of the 14 skills are equal. Gold 173. On the board: 22 open to-dos, 4 dailies (the longest streak 34) and 4 rewards; Nick compares those and the gold with Habitica.
  - The daily of yesterday cannot be marked on the day of the import, by design (E14 of `h2-engine.md`): on the day of the cutover, mark it in Habitica before importing.
  - The copy of the vault is `~/Documents/logos-ensayo`: the 779 files that are not hidden, with a new `.obsidian` that only has the plugin of `develop` (2.0.0). No credentials, no settings and no sync were copied.
  - The previews ask for the Vercel login, which the plugin cannot give, so the copy plays against the server run on this computer (`http://localhost:3000`) with the test database. For the phone (step 4) another way is needed: the plugin takes only `https` outside its own device.
- **L9 (2026-12-29), the first play with the plugin.** Nick connected the copy of the vault ("connected with the kay \"ensayo\": it can read, play and edit") and played. Read in the test database: two dailies and a to-do completed, a daily undone, the five items of the checklist of the morning routine ticked and the routine completed (streak 34 to 35, with its bonus of 10 XP and 5 gold), a reward bought and another one added. Every amount is the one of the rules: 1785 XP and 30 more, 173 gold and 6 less. No note changed in either vault.
  - The reward "nueva" is still there and no request to delete it reached the server: to ask Nick whether he tried. Not played yet: undoing a to-do, without a connection, and the copy in the vault.
- **L10 (2026-12-29), the rest of steps 3 and 5, played by Claude.** Nick: "Luego pruebo esto o no lo puedes probar tu?". Played in a hidden Obsidian 1.16.2 on this computer, with a private copy of the copy of the vault and the same user of the test database, and compared with the database after each step.
  - The reward "nueva" was deleted from the Shop. What Nick had deleted at 22:30:17 UTC was the daily "Leer 10 minutos", from its card. Adding and deleting another reward shows its notice.
  - A to-do created, completed, undone and deleted from its card: +10 XP and +2 gold, and the same back.
  - Without a connection: completing and undoing show "1 change waits for your server", the change is still there after Obsidian is reopened, and it reaches the server once when the connection is back. The Shop says that nothing can be bought and has no Buy.
  - The copy in the vault, turned on in the settings: it wrote `Character.md`, `Purse.md` (the purchase only), two skills and a new `Ledger/2026-12.server.md`, and no other of the 779 notes. Its amounts are those of the server. After an undo, `total_xp` goes down at the next sync, not at once; a second sync adds nothing. A locked skill stays at 0, as the rules say.
  - An agent (Claude Code, with the configuration of the README of `dromos-api` and its own key) read the character and created, completed and deleted a to-do through `/mcp`.
  - Left in the test user: 10 XP and 2 gold of the agent's to-do (1825 XP, 169 gold). The key `rehearsal-agent` is revoked, and the private copy is deleted. `logos-ensayo` did not change.
  - Not seen: the phone, and the plugin in a visible window with the settings open in another one, where a hidden Obsidian opened the card of a quest over the settings.
- **L11 (2026-12-29), the import against Habitica.** Asked whether 173 gold, 22 open to-dos, 4 dailies and 4 rewards of their own (without those of Kairos) are what Habitica shows, Nick: "Si coincide". With L8, step 2 of the rehearsal is closed.
- **L12 (2026-12-29), the phone is prepared.** Nick: "Dale", to a test user in production and a copy of the vault in the phone. The user is new and separate, with four invented tasks, two rewards and the key `rehearsal-phone` (`read`, `play`, `edit`): the phone takes only `https`, and the previews ask for the Vercel login. The folder for the phone is `logos-ensayo` with that account and the Sync plugin turned off. To do at the end: revoke `rehearsal-phone` and delete the folder from the phone; the user stays, since no command deletes one.
- **L13 (2026-12-30), the passphrase of the backup.** Asked to open a real backup with the passphrase they had kept, Nick: "no recuerdo cual es la clave". The backups of 2026-12-29 (52611549073 and 52614484748) cannot be opened by anyone; the last one held 2 test users and one task, and no real game was in production yet. Nick replaced it with a script that shows a new one, asks for it back from where it was saved, sets the secret of GitHub, runs a backup and opens it. It ended in "DONE: the passphrase you saved opens the new backup" (run 52749993835, green, 13 tables). With this, the part of S5 about the passphrase is proven.
  - Still open for S5: every run so far was started by hand. The scheduled one of 09:17 UTC on 2026-12-30 had not appeared at 12:37 UTC, with the workflow active on `main`. One scheduled run in green must be seen before the cutover.
- **L14 (2026-12-30), the phone, step 4 done.** Nick opened `logos-ensayo` on the phone (Samsung SM-M556B, Android 16) and played it against production. "termine, revisa, todo funciono bien", and after the correction below, "listo ya lo hice, ya si me aparecio".
  - Read back from the server: a to-do completed and taken back, the daily of today and the one of yesterday (streak 2), a purchase charged once, a to-do completed in airplane mode that arrived once, and one with its two subtasks ticked. It adds up: 30 XP and 4 gold. Obsidian Sync stayed off in that folder.
  - Said by Nick and not measured: the messages without a connection, and that the Shop has no **Buy** then.
  - Found: a quest with one or two subtasks did not show them, so they could not be ticked. Corrected and played again on the phone (L23 of `m14-h3-plugin.md`).
  - The scheduled backup of the day had not appeared at 14:37 UTC, over five hours after its time.
- **L15 (2026-12-30), the rehearsal is closed, and another way for Kairos.** Nick: "borra la carpeta y anula las dos claves porfavor".
  - `logos-ensayo` was already gone from the phone when the agent looked, so nothing was deleted there. The keys `rehearsal-phone` (production) and `ensayo` (test database) are revoked, and each server answers 401 to them. The server on this computer is stopped and the agent's copy of the folder deleted. The user of the rehearsal stays in production with no active key.
  - Nick asked: "y si borramos la app y la volvemos a cargarr sin la clave de firma?". It can be done. Read on the phone: it has Kairos 1.6.0 (versionCode 8, updated on 2026-12-12, signed with the same key as before), not the 1.3 that `HANDOFF.md` of Kairos describes. So its own backup is the complete one, and the new version reads a backup of before.
  - That backup leaves out the sessions of the modes, the garden, the proverbs and the review of verses. The build is a debug one, so `run-as` reaches its private folder: the whole database can be copied out before and put back after. That way is **not tried yet**.
  - Lost either way: the key of the account, which changes in the cutover anyway, and the permissions of Android, to be granted again.
  - Nothing of Kairos was changed on the phone. To be tried first on an emulator, which this computer does not have installed.
- **L16 (2026-12-30), Kairos reinstalled on a virtual phone.** Nick: "te doy el  si", to installing the emulator of Android on this computer and copying the data of Kairos to it, changing nothing on the phone.
  - The virtual phone had Android 16 and no network. With the application and the data taken from the Samsung it opened as on the phone. The new version over it was refused (`INSTALL_FAILED_UPDATE_INCOMPATIBLE`), as expected without the key.
  - Uninstalled, installed again and the data put back before opening it: the database went from version 19 to 20 with the 17 tables identical row by row, and no crash in the five tabs. Going back to the version of today with the same copy worked too.
  - After opening it, only the unlocks of that day changed: Kairos counts them again from the phone it is on.
  - Not tried: the Samsung itself, and a copy that Android may restore on its own from the account of Google. The steps delete it before writing ours.
  - The virtual phone and every copy of the data and of the application are deleted. The emulator stays installed, for the day. The steps are in the `HANDOFF.md` of Kairos.
- **L17 (2026-12-30), brought forward.** Nick: "no podemos ir  avanzando en algo mas?".
  - The scheduled backup: no cause found on our side. The workflow is active on `main` and passes when started by hand; no run of `17 9 * * *` had appeared by 15:01 UTC. A second hour, 16:43 UTC, is on the local `main` of `dromos-api` (`c0763ab`), not pushed.
  - Kairos 2.0.0 (versionCode 9) on its local `develop`: 2225 tests passed and the build gives that version.
  - What 1.0.0 waits for, read in the vault: no broken row is left in the ledgers of November and December, and three devices write their own file since 2026-12-28 (desktop, phone and tablet). The fourth has none. Two weeks from that day end on 2027-01-11.
  - Whether the cutover has to wait for 1.0.0 is for Nick to decide: S7 of `m14-own-backend.md` says that 1.0.0 ships with Habitica.
  - `develop` of Dromos has never been pushed. Looked at for private data before proposing it: no key, database address, email or device serial; the test data is invented; the address of the server is in L4 of this document.
- **L18 (2026-12-30), pushed.** Nick: "dale te doy permiso", to three branches: `main` of `dromos-api` (`c0763ab`), `develop` of Kairos (`88951f9`) and `develop` of Dromos (`3d366f2`, its first push). No tag, no deploy asked for, nothing on a device.
- **L19 (2026-12-30), Kairos is on the tablet too.** Nick: "si kairos esta instalado en la talbet, aunque no esta funcionando del todo  bien", and to looking at it, "si dale revisala porfavor". Read only; nothing was changed on it, and the copy of its data is deleted.
  - Tablet TCL, Android 16, Kairos 1.6.0 (versionCode 8), signed with the same key as the phone. The permissions of Android and the battery exemption are granted.
  - The service that enforces the limits is not running, and its last start is of 2026-12-26. The system of TCL closes Kairos in the background and denies it to start on its own. What stopped it the first time is no longer in the log.
  - Kairos notices every 15 minutes and only warns: it does not start the service again. Proposed to Nick for 2.0.0, not approved yet.
  - It has no score rule and no Obsidian folder, so today it neither scores nor writes the note of the day. The server would not stop two of them: a repeated request is recognized by the key of each application.
  - Step 6 of the day covers both devices now.
- **L20 (2026-12-30), the last check before the day, and Kairos starts its protection again.**
  - The backup ran on its own for the first time: run `52797212520`, event `schedule`, 16:58 UTC, on `c0763ab`, green, with its restore compared. It came with the second hour (16:43 UTC), 15 minutes late. The one of 09:17 UTC never appeared that day.
  - Nick: "dale is", to Kairos starting its own protection again. Done, merged into its local `develop`, not pushed. Every 15 minutes, a stopped protection is started; the warning comes only if it could not be.
  - 2233 tests passed. On a virtual phone with Android 16: with the service stopped and the process killed it came back on its own; with neither of the two exemptions of Android it is refused and warns.
  - Not seen on the tablet, where the system of TCL may still stop it. It gets there with 2.0.0, on the day.
  - Nothing technical is left before the day. What is left is Nick's: whether it waits for 1.0.0, and the date.
- **L21 (2026-12-30), 1.0.0 is not waited for.** Nick: "si dale porfavor" (L24 of `m14-own-backend.md`). Only the date is missing. It is not a go-ahead for the day itself: importing, publishing 2.0.0 and reinstalling Kairos are asked for on that day.
  - Added to step 1: the dailies of yesterday, a finding of the rehearsal that was only in this log, and 0.37.0 on the four devices. On 2026-12-30 three have written their ledger of December (desktop, phone and tablet).
- **L22 (2026-12-30), tonight, from another computer.** Nick: "hoy mismo podriamos hacerlo no? seria en la noche donde tenga las otras dos maquinas", and about the computer where this was prepared, "esta no la voy a tener".
  - "To go on from another computer" is now "The day, from another computer", with the commands. Each step that writes, publishes or installs still asks for Nick's yes at that moment.
  - Tried here as if it were that computer, from new clones of GitHub: the server installs and its commands reach production from an empty folder (only read), and Kairos builds as 2.0.0 (versionCode 9). Production and Habitica answered at 13:35.
  - Not tried: that computer itself, its key and its Vercel session.
- **L23 (2026-12-31 to 2027-01-02), the cutover.** Run from the Omarchy machine.
  - 12-31, A to E3. The dry run had no warning or problem; `--write` was run by Nick: 206 to-dos (36 forgotten by Habitica), 4 dailies, 0 habits, 4 rewards (46 of Kairos left out), 18 tags, 14 skills, 222 ledger rows, 1865 XP, level 5, 220 gold in 5 entries. A manual backup was green. Nick made the seven keys. Dromos 2.0.0 was published (`f814490`, tag `2.0.0`, release run 52983419586).
  - A4 looks at the wrong file on this machine: Gradle signs with `~/.config/.android/debug.keystore`, which matches the phone and the tablet (`07:45:27:DA...`), not with `~/.android/debug.keystore`. So Camino B: `install -r`, nothing uninstalled.
  - 01-01, F, phone. Data, installed APK and `.kbk` copied and checked (19 tables, 2412 rows, integrity ok). Kairos 2.0.0 installed over 1.6.0, account verified, protection in the foreground, one real purchase seen in the Gold tab.
  - 01-01, F, tablet. Data and APK copied and checked (111 rows); no `.kbk`, Nick's choice. Kairos 2.0.0 installed over 1.6.0, protection in the foreground.
  - 01-02, Nick: the accounts of the tablet, the phone and the desktops are set, the copy in the vault is on, the quest with Undo was tried, and Esdras is connected. Not seen from here. Not confirmed: on the tablet, auto-start allowed and no score rule or Obsidian folder.
  - Scheduled backups green up to 01-02. To be looked at until 2027-01-14; then H7.
