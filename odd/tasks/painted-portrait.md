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
| T2 | S1-S5 (keying, placement and code, once the paintings arrive) | pending | waiting for the user's paintings | |
| T3 | release | inline | pending, on the user's go-ahead | |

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
