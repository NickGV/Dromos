# Dromos

Obsidian plugin (TypeScript, React 18, esbuild): the user's productive life as a calm RPG over the Logos vault. Character from `Dromos/Character.md`, quests, progress and gold from the user's own server (`dromos-api`), campaigns and a scribe guide.

Generic Obsidian plugin rules (manifest, releases, privacy, mobile, listeners) live in @AGENTS.md. This file only adds what is specific to Dromos.

## Commands

- `npm test` — Vitest (`test/`). `npm run test:watch` while iterating.
- `npm run lint` — ESLint with `eslint-plugin-obsidianmd`.
- `npm run build` — `tsc -noEmit` then production esbuild. Run it before saying a change is done.
- `npm run install:local` — builds and copies `main.js`, `manifest.json`, `styles.css` into `$DROMOS_VAULT/.obsidian/plugins/dromos`. The default vault is `~/Documents/logos` (the Logos vault); set `DROMOS_VAULT` to use another one.

## Architecture (hexagonal)

```
src/
  domain/       pure rules and models (character, quest, rules/LevelCurve, ledger, skill, campaign)
  ports/        interfaces: GameServer, WriteQueue, GameCopy, Clock, SettingsStore, one repository per kind of note
  application/  use cases: SyncGame, SyncQuests, PlayTask, TaskOutbox (what waits for a connection), CopyGame (the copy in the vault)
  adapters/     server/ (client of the API, and what the device remembers), vault/ (the notes), obsidian/ (settings, device store)
  composition/  createDromos.ts wires adapters into use cases
  ui/           atomic design: atoms, molecules, organisms, containers, presenters
  main.ts       plugin lifecycle only
test/           mirrors src/; fakes in test/fakes, answers of the server in test/fixtures/server
```

Rules that keep it honest:

- Dependencies point inward: `domain` imports nothing; `application` imports `domain` and `ports`; only `adapters` and `ui/DromosView` touch `obsidian`.
- Tests never import `obsidian`. The HTTP function is injected into `ServerClient`; the real one wraps `requestUrl` with `throw: false`.
- UI is container/presenter: only containers (`ui/containers`) call `application/`; organisms render props; view-model logic lives in `ui/presenters` and is unit-tested.
- Missing frontmatter fields fall back to defaults, never `NaN`. A missing `Character.md` shows an empty state naming the note, never invented data.
- The server's key lives only in the plugin's `data.json` (masked input). It must never reach the console or any vault note. So must the Habitica token an older version left there.
- No polling: Dromos asks the server on open, on the manual button, after a write and when the connection comes back.
- The server applies the rules and keeps the progress. The plugin computes no XP nor gold; it only decides the unlocks, whose evidence is in the notes, and tells them.
- The contract of the API is frozen: a change begins in `dromos-api`.

## Workflow

- Work is tracked with ODD feature documents in `odd/tasks/<feature>.md` (specs `S#`, tasks, log). Read the document up to `## Log` before touching a feature and report which `S#` you covered. M1 is `odd/tasks/m1-character.md`.
- Conventional Commits, work units of about 400 authored lines on a feature branch (`feat/<name>`), tests and docs alongside the behavior.
- Commits use the personal identity already set in this repo's local git config (NickGV). Do not change it.
- TDD when a deterministic test is possible: observe RED, then GREEN.
- Never commit `main.js`, `data.json`, or `node_modules`.

## Releases

- Bump `manifest.json` and `versions.json` with `npm version`, then push a tag equal to the version, no leading `v`.
- `release.yml` publishes the GitHub release as soon as the tag is pushed, so pushing a tag IS the release. It publishes nothing if the tag is not the version in `manifest.json`, if the tagged commit is not on `main`, or if the tests, the lint or the build fail. To retry, commit the fix, delete the tag here and on the remote, tag the fix commit with the same version (not `npm version`, which refuses an unchanged version) and push the tag.
- `develop` holds unreleased work and is never tagged. Push `main` before the tag, or together with it: the release checks the tagged commit against the remote `main`.
- The repo is public, so BRAT needs no token. Users install through BRAT on every device, Android included.

Which number goes up (Semantic Versioning, by what changed for the user, not by the size of the release):

| What changed | Command | Example |
|---|---|---|
| Only fixes, nothing new | `npm version patch` | 0.6.0 → 0.6.1 |
| Something new the user can use | `npm version minor` | 0.6.0 → 0.7.0 |
| Something that forces the user to change their notes or data | `npm version major` | 1.0.0 → 2.0.0 |

- Before 1.0 the first number stays at 0: a breaking change raises the second number and the changelog says so. 1.0.0 is the user's decision, and it closes M13. Its done criteria live in the vault (`02-Phases.md`, M13): the per-device ledger on every device and the old ledger repaired, two weeks without errors on all of them, and the docs up to date. M13 adds no features: during those two weeks only fixes are released, and a version that changes behavior restarts the count.
- Tag only when there is something the user wants on their devices, not per commit, and only with their go-ahead, because a pushed tag publishes. Changes that do not reach the plugin (internal notes, CI) get no tag of their own.

## Vault contracts (live in the Logos vault, not here)

Planning lives in the vault under `02 - Projects/Dromos/` (Charter, Architecture, Phases, Tech-Decisions ADR-001..013, Game-Design, Open-Questions, Visual-Design). The ones this code depends on:

- ADR-013: closed dictionary of 17 English `type` values and English tags; `archeion` is the area hub type.
- Q020: Esdras (the vault agent) is the only writer of `study-session` notes. Dromos only reads them.
- ADR-007: secrets stay in plugin `data.json`.

If a change needs a contract that is not written down here, ask the user to point to the vault note instead of guessing.

## Language

Code, comments, UI copy, tests, docs and commits are in English. Obsidian UI strings use sentence case.
