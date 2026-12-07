# Painted portrait: the character's portrait on the plaque, painted like the walker

Objective: the portrait in the character's plaque shows the user's painting of the character at its stage, so the plaque and the walker on the road show the same painted person.
Branch: `feat/painted-portrait`. Delivery: merge into main, release on the user's go-ahead. Test runner: Vitest (`npm test`), plus `npm run lint` and `npm run build`.

## Specs

- **S1** One painting per stage (12), in the plaque's portrait (user, L1: "si dale" to "Tu retrato en la placa pintado, con el mismo método de las etapas, para que la placa y el caminante muestren al mismo personaje").
  - **Making them:** each is painted on flat green from the stage's pose guide and the stage's painted walker, then keyed and placed over the drawn niche.
  - **Files:** `portrait-<stage>.<ext>` in the art folder, with the own-art naming rules.
- **S2** The skills' objects on the bust are the painted objects already in the vault (`object-<skill>`), at the bust's own anchors. An object without a painting stays drawn.
- **S3** (assumption) The niche keeps its drawn background per theme. In the dark theme the painted bust takes the night grade, as the walker does (`gradeMatrix`), at no measurable cost.
- **S4** A stage without its painting keeps the drawn bust. Without portrait paintings the plaque looks exactly as before.
- **S5** `docs/own-art.md` gives the portrait guides and prompts, and `tools/art` prepares the portraits.

## Tasks

| ID | Specs | Route | Status | Evidence |
|----|-------|-------|--------|----------|
| T1 | S1, S5 (kit: guides, references, prompts) | inline | done | L2 |
| T2 | S1-S5 (keying, placement and code, once the paintings arrive) | inline (one behavior: tools, code, docs) | done | `1b84a05` (plugin, docs), `cd19923` (tools); L3, L4 |
| T3 | release | inline | done | 0.31.0 (`4e48995`); L5 |

## Log

- **L1** (2026-11-27, user): after the shelf loops, I listed the open options. The first was "Tu retrato en la placa pintado, con el mismo método de las etapas, para que la placa y el caminante muestren al mismo personaje. Te armaría las guías y los prompts como hice con el caminante." I asked "¿Seguimos con el retrato?" and the user answered "si dale".
- **L2** (2026-11-27): T1, the kit, is done. It is in `~/Downloads/dromos-retrato/`.
  - **Guides:** `guias/01-corredor.png` … `12-sabio.png`. These are the real `CharacterPortrait` for each stage without objects, at 1000 × 1240 (10 px per unit of the niche's 100 × 124 view box, so 4:5). The arch's clip, frame and molding are left out, on white (scratch harness `portrait-kit/`). The bust faces the viewer, with the staff and its lantern at the left. From the scholar on, a scroll is in the hand.
  - **References:** `referencias/NN-<stage>.jpeg`, the user's painted walker of each stage. Stages 03-06 carry the composited satchel, so the strap shows on the bust.
  - **Prompts:** `prompts.md`, one per stage.
    - **Identity:** the same man as the reference, at the same age.
    - **Framing:** facing the viewer, as the guide frames him.
    - **Background:** flat green, 4:5.
    - **Each stage's look:** hair, beard, garment, hat, stripes, strap, scroll.
    - **Objects:** none to paint; the existing painted objects are reused.
  - **Route:** the code (T2) waits for the paintings.
- **L3** (2026-12-07, user): "si continuemos con lo del retrato porfavor / estas son las imagenes", with the 12 paintings (`~/Downloads/1.jpeg` … `12.jpeg`, stages in order, 1856 × 2304 or 1817 × 2272, about 4:5).
  - **What they show:** every face sits higher than the drawn bust's, by 10 to 20 niche units, at about the drawn face's size (the eyes 12.4 to 15.6 units apart against the drawing's 13.9).
  - **Plan:** `tools/art/portrait/prep.py` keys each painting and maps it into the niche's own box by its eyes onto the drawn eyes (one scale and a shift), so the bust's anchors fall on the painted head and shoulders as they do on the drawing. The eyes are found with OpenCV's Haar cascades, which OpenCV 5 dropped, so `requirements.txt` pins OpenCV below 5.
- **L4** (2026-12-07): T2 is done, in `1b84a05` (plugin, tests, `docs/own-art.md`, guides) and `cd19923` (`tools/art/portrait/`).
  - **Preparation:** `prep.py` found the eyes of all 12 paintings on its own and warned of no cut edge inside the arch. The wayfarer runs off its painting above the niche's base and grew ×1.084 to reach it; the apprentice, student and scholar ×1.002 to ×1.004; the rest not at all. Each `portrait-<stage>.webp` is 400 × 496, 22 to 25 KB, and the 12 are in the vault's `Dromos/Arte/`.
  - **S1, S2:** `walkerArtFrom` reads `portrait-<stage>`; `bustArtView` gives the plaque, the character card and the stage card (its bust and its 12 cells) the stage's painting and the painted objects. The shield lies under the painting, every other object over it at the bust's anchors. The wax tablet and the scroll of the Law keep the drawn raised hand that holds them, and the pendant its drawn cord: on the painting they read flatter than the painted objects.
  - **S3:** each painted niche carries its own night filter (`gradeMatrix(HOUR_GRADES.night)`); in the dark theme it applies to the niche's images only, as on the painted walker, so drawn objects keep the dark theme's colours. The real Home was checked in Chrome in both themes. Cost, the real Home in the dark theme at night (`tools/art/perf/screens.cjs`, median of 3): with the portraits 3.4% CPU painted and 7.3% with the loops, against 3.3% and 7.8% without them, within the runs' own spread (3.2 to 5.2).
  - **S4:** without portrait paintings the markup of 48 character portraits across the 12 stages, Esdras's portrait, the character card and three stage cards is byte for byte the base's (503,371 bytes).
  - **S5:** `docs/own-art.md#portrait-the-painted-portrait-on-the-plaque` with the guides in `docs/own-art/portrait/` and the shared prompt with the 12 looks of the kit; `tools/art/README.md#the-plaques-portraits`. The `key_green.py` refactor writes the same PNG as the base.
  - **Checks:** 197 files and 2721 tests pass, lint has 0 errors (the 4 warnings were already there), the build passes.
  - **Idea, not done:** the painted lantern has no night glow, as the drawn one has.
  - **Next:** T3, the release (minor, 0.31.0), on the user's go-ahead.
- **L5** (2026-12-07, user): to "¿Saco la release 0.31.0 (merge a main y tag, que publica en BRAT)?" the user answered "si dale porfavor". T3 is done: the changelog entry `a168864`, the feature merge `26da0b8`, `release/0.31.0` with `695496c` and `e3cc055` (`npm version minor`), the release merge `4e48995`, tag `0.31.0`. On main 2721 tests pass, lint has 0 errors and the build passes. The release run 47928408375 and the main build 47928403721 succeeded, and the release carries `main.js`, `manifest.json` and `styles.css`.
