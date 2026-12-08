# Portrait lantern and hand: the painted portrait's lit lantern and its held objects

Objective: the two follow-ups of painted-portrait: the painted portrait's lantern glows at night as the drawn one does, and the objects held up in his hand read as painted on the painted portrait.
Branch: `feat/portrait-lantern-hand`. Delivery: merge into main, release on the user's go-ahead. Test runner: Vitest (`npm test`), plus `npm run lint` and `npm run build`.

## Specs

- **S1** In the dark theme the painted portrait's lantern glows, as the drawn bust's and the painted walker's do (user, L1: "el brillo nocturno del farol pintado").
  - Each painting's lantern hangs where the painter put it (up to 20 niche units from the drawn one), so the light is found per painting by `tools/art/portrait/prep.py`, not placed at a fixed spot: `portrait-<stage>-lamp.<ext>`, the lantern's light in the niche's box, beside each portrait.
  - A portrait without its lamp file shows no light, and looks as in 0.31.0.
- **S2** The objects held up in his hand on the painted portrait, the wax tablet and the scroll of the Law (user, L1: "los objetos que se sostienen en la mano (la tablilla y el rollo de la Ley), que siguen con la mano dibujada") read as painted.
  - How (user, L4: "Pintar mano y objeto"): the user paints the raised hand holding each object, `portrait-hand-cronista` and `portrait-hand-exegeta`, from a guide; on a painted portrait each replaces the drawn hand and object. The same hand at every stage. Without them the drawn hand stays, as in 0.31.0.

## Tasks

| ID | Specs | Route | Status | Evidence |
|----|-------|-------|--------|----------|
| T1 | S1 (prep.py finds the lantern and writes its light; the niche shows it at night; docs) | inline (one behavior: tools, code, docs) | done | `d80b78f`; L3 |
| T2 | S2 (code, tools, guides, docs, the kit) | inline (one behavior) | done | `528d3ac`; L5 |
| T3 | S2 (the user's two hand paintings: prepare, check, place in the vault) | inline | pending, on the user's paintings | |
| T4 | release (0.32.0: the lantern and the hand's code; the hands wait on T3) | inline | done | `e025f8c`; L6 |

## Log

- **L1** (2026-12-07, user): after the 0.31.0 release I wrote "Quedan dos ideas sin hacer, para cuando quieras: el brillo nocturno del farol pintado y los objetos que se sostienen en la mano (la tablilla y el rollo de la Ley), que siguen con la mano dibujada." The user answered "continuemos con esas ideas porfavor".
- **L2** (2026-12-07): the painted lanterns. Over the 12 prepared portraits, the drawn lantern's spot ((26, 36.9) in the niche, (22.9, 36.9) from the scholar on) misses the painted lantern by up to 20 units: the runner's, the pilgrim's, the counsellor's and the sage's hang about 17 to 21 units lower. A fixed glow, as on the walker (whose painting is mapped by its staff), would light the air. A browser-side colour key cannot find them either: the runner's glass is too dim and the sage's white hair as bright. Found offline by brightness in the upper left, the largest component lands on the glass in 11 of 12; the sage's needs a warmth test to skip his hair. Plan: `prep.py` finds the glass and writes the lantern's light as its own transparent file, laid over the graded portrait in the dark theme only.
- **L3** (2026-12-07): T1 is done in `d80b78f`.
  - **Finding the glass:** in the upper left (x < 35, y < 70 niche units), among the brightest opaque pixels, the pane with the highest contrast against its 7-pixel ring wins (glass in a dark frame scores about 46 to 64; the sage's hair 39 to 46), with the panes within 4 units of it, then grown through the pixels at least 72% as bright, inside a box 3 units around them, up to the frame. It lands on the whole glass in all 12 (`probe/lamp-<stage>.png`), the sage's included.
  - **The light:** `portrait-<stage>-lamp.webp`, 400 × 496 like the portrait, about 8 KB: the glass in its painted colour warmed (×1.04, ×0.95, ×0.74) at 85%, over a halo of radius 14 units in the dark lamp colour #f6c66a, 0.7 to 0.22 at 45% to 0, as the painted walker's glow. The 12 are in the vault's `Dromos/Arte/`. `lamps.json` points the search at a spot, or turns a stage's light off. The portraits `prep.py` writes are byte for byte those of 0.31.0.
  - **The plugin:** `walkerArtFrom` reads `portrait-<stage>-lamp` into `lamps`; `bustArtView` gives `lamp`, `null` without it; the niche lays it right after the portrait and before the objects over it; the night filter now skips it (`image:not(.dromos-portrait-lamp)`) and the light theme hides it, as the drawn bust's glow.
  - **Checks:** RED observed (10 failing), then 197 files and 2724 tests pass; lint 0 errors (the 4 warnings were already there); the build passes. Differential against main: without lamp files the 72 painted and drawn portraits (12 stages × 3 sets of objects) render byte for byte the same (305,004 bytes). The real Home in Chrome: lit in the dark theme at night, unchanged in the light theme.
  - Risk: none (additive file and field; the differential shows no change without the new files).
- **L4** (2026-12-07, user): to "La tablilla de cera y el rollo de la Ley se sostienen en alto con una mano dibujada (manga y mano), que sobre tu retrato pintado se ve plana. ¿Cómo lo resolvemos?", with the options "Pintar mano y objeto (Recomendado)", "Objeto sin mano" and "Dejarlo como está", the user chose "Pintar mano y objeto (Recomendado)".
- **L5** (2026-12-07): T2 is done in `528d3ac`.
  - **The frame:** `HAND_FRAME` (BustBody.tsx), x -18 to 14 and y -14.6 to 33.4 in the hand's units around the held object's origin, 2:3: from above the object down to the end of the drawn sleeve, behind the level medallion. The niche lays it at (78.8, 68.32), 1.2 niche units per unit (measured).
  - **The plugin:** `walkerArtFrom` reads `portrait-hand-<skill>` into `hands`; `bustArtView` gives the hands of the objects he holds up (spot `hand`) that he carries; on a painted portrait the hand layer draws `image.dromos-portrait-hand` in the frame at the hand's anchor in place of `HoldingHand` and the object; the night filter grades it like the painted objects. A drawn bust keeps its drawn hand.
  - **The tools:** `guides.cjs` renders `guides/hand-<skill>.png` (640 × 960, the drawn raised hand with its object) and adds to `portrait-set.json` the frame, each drawn hand's box, the sleeve's centre and end, and the hand's place in the niche; the rest of the set is unchanged. `prep.py` lays `in/hand-<skill>.*` in the frame as painted from the guide (width on the frame's width, bottom on its bottom, the sleeve's centre on the drawn sleeve's: the portraits showed the painter keeps a guide's scale within about 12% but moves things) and writes `out/portrait-hand-<skill>.webp` (256 × 384) and `probe/hand-<skill>.png` over the runner's portrait. Self-test with the guides themselves on green: the boxes land within 0.15 units of the drawn ones.
  - **The kit:** `~/Downloads/dromos-mano/`: `guias/1-tablilla.png`, `2-rollo.png`; `referencias/1-tablilla.png`, `2-rollo.png` (the user's painted objects on white) and `retrato.jpeg` (the student's raw portrait); `prompts.md`. The same prompts are in `docs/own-art.md`.
  - **Checks:** RED observed (7 failing), then 197 files and 2727 tests pass; lint 0 errors (4 old warnings); build passes. Differential against main: without lamp or hand files the 72 portraits render byte for byte the same (305,004 bytes, the tablet in 24 of them).
  - Risk: none (additive files and fields; no change without them).
- **L6** (2026-12-07, user): to "puedo mergear el farol (T1) y sacar release", the user answered "si". Released 0.32.0 (`e025f8c`, merged into main): the lantern glows, and the hand code is in, inert until `portrait-hand-cronista` and `portrait-hand-exegeta` exist. T3 stays pending on the user's paintings and ships as a patch or minor when they arrive. Checks on the branch before merging: 197 files and 2727 tests pass, lint 0 errors, build passes.
