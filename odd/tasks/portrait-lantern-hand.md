# Portrait lantern and hand: the painted portrait's lit lantern and its held objects

Objective: the two follow-ups of painted-portrait: the painted portrait's lantern glows at night as the drawn one does, and the objects held up in his hand read as painted on the painted portrait.
Branch: `feat/portrait-lantern-hand`. Delivery: merge into main, release on the user's go-ahead. Test runner: Vitest (`npm test`), plus `npm run lint` and `npm run build`.

## Specs

- **S1** In the dark theme the painted portrait's lantern glows, as the drawn bust's and the painted walker's do (user, L1: "el brillo nocturno del farol pintado").
  - Each painting's lantern hangs where the painter put it (up to 20 niche units from the drawn one), so the light is found per painting by `tools/art/portrait/prep.py`, not placed at a fixed spot: `portrait-<stage>-lamp.<ext>`, the lantern's light in the niche's box, beside each portrait.
  - A portrait without its lamp file shows no light, and looks as in 0.31.0.
- **S2** The objects held up in his hand on the painted portrait, the wax tablet and the scroll of the Law (user, L1: "los objetos que se sostienen en la mano (la tablilla y el rollo de la Ley), que siguen con la mano dibujada") read as painted. How: the user's decision, pending.

## Tasks

| ID | Specs | Route | Status | Evidence |
|----|-------|-------|--------|----------|
| T1 | S1 (prep.py finds the lantern and writes its light; the niche shows it at night; docs) | inline (one behavior: tools, code, docs) | done | `d80b78f`; L3 |
| T2 | S2 | inline | pending, on the user's decision | |
| T3 | release | inline | pending, on the user's go-ahead | |

## Log

- **L1** (2026-12-07, user): after the 0.31.0 release I wrote "Quedan dos ideas sin hacer, para cuando quieras: el brillo nocturno del farol pintado y los objetos que se sostienen en la mano (la tablilla y el rollo de la Ley), que siguen con la mano dibujada." The user answered "continuemos con esas ideas porfavor".
- **L2** (2026-12-07): the painted lanterns. Over the 12 prepared portraits, the drawn lantern's spot ((26, 36.9) in the niche, (22.9, 36.9) from the scholar on) misses the painted lantern by up to 20 units: the runner's, the pilgrim's, the counsellor's and the sage's hang about 17 to 21 units lower. A fixed glow, as on the walker (whose painting is mapped by its staff), would light the air. A browser-side colour key cannot find them either: the runner's glass is too dim and the sage's white hair as bright. Found offline by brightness in the upper left, the largest component lands on the glass in 11 of 12; the sage's needs a warmth test to skip his hair. Plan: `prep.py` finds the glass and writes the lantern's light as its own transparent file, laid over the graded portrait in the dark theme only.
- **L3** (2026-12-07): T1 is done in `d80b78f`.
  - **Finding the glass:** in the upper left (x < 35, y < 70 niche units), among the brightest opaque pixels, the pane with the highest contrast against its 7-pixel ring wins (glass in a dark frame scores about 46 to 64; the sage's hair 39 to 46), with the panes within 4 units of it, then grown through the pixels at least 72% as bright, inside a box 3 units around them, up to the frame. It lands on the whole glass in all 12 (`probe/lamp-<stage>.png`), the sage's included.
  - **The light:** `portrait-<stage>-lamp.webp`, 400 × 496 like the portrait, about 8 KB: the glass in its painted colour warmed (×1.04, ×0.95, ×0.74) at 85%, over a halo of radius 14 units in the dark lamp colour #f6c66a, 0.7 to 0.22 at 45% to 0, as the painted walker's glow. The 12 are in the vault's `Dromos/Arte/`. `lamps.json` points the search at a spot, or turns a stage's light off. The portraits `prep.py` writes are byte for byte those of 0.31.0.
  - **The plugin:** `walkerArtFrom` reads `portrait-<stage>-lamp` into `lamps`; `bustArtView` gives `lamp`, `null` without it; the niche lays it right after the portrait and before the objects over it; the night filter now skips it (`image:not(.dromos-portrait-lamp)`) and the light theme hides it, as the drawn bust's glow.
  - **Checks:** RED observed (10 failing), then 197 files and 2724 tests pass; lint 0 errors (the 4 warnings were already there); the build passes. Differential against main: without lamp files the 72 painted and drawn portraits (12 stages × 3 sets of objects) render byte for byte the same (305,004 bytes). The real Home in Chrome: lit in the dark theme at night, unchanged in the light theme.
  - Risk: none (additive file and field; the differential shows no change without the new files).
