#!/usr/bin/env python3
"""Prepares the painted portraits of the plaque for Dromos: re-runnable, stage by stage.

  python -I tools/art/portrait/prep.py WORK_DIR

WORK_DIR is the folder portrait/guides.cjs filled (portrait-set.json), with the raw paintings in in/:
in/<stage>.(jpeg|jpg|png) for each stage painted, on flat green.

1. Keys each painting out of its green (keying/key_green.py), at its full size.
2. Finds the painted eyes with OpenCV's Haar cascades: the largest face, then the two largest eyes in its upper
   half side by side. A painting whose eyes are not found stops the script; give them by hand in WORK_DIR/eyes.json,
   {"<stage>": [[x, y], [x, y]]} in the raw painting's pixels, which also overrides a detection.
3. Maps the painting into the niche's own box (portrait-set.json's viewBox, the 100 x 124 of Portrait.tsx) with one
   uniform scale and a shift that lay its eyes on the drawn eyes of the stage: the centre between them on the drawn
   centre, their distance on the drawn distance. So the bust's object anchors fall on the painted head and shoulders
   as they do on the drawing, with no numbers per painting. A figure that runs off the painting's bottom but would
   end above the niche's base grows around the eyes' centre just enough to reach it.
4. Writes out/portrait-<stage>.webp, transparent, PX pixels per unit (400 x 496).
5. Reports each mapping in report.json and on stdout, and warns when a painting's own edge, where the figure runs
   off it, falls inside the arch's opening: the niche would show a straight cut there. Repaint it with more margin,
   or give eyes.json a nudge.

Needs Pillow, OpenCV below 5 (its Haar cascades) and cwebp (CWEBP, else on PATH).
"""
import json
import os
import subprocess
import sys

import cv2
import numpy
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'lib'))
sys.path.insert(0, os.path.join(HERE, '..', 'keying'))
from binaries import cwebp  # noqa: E402
from key_green import key  # noqa: E402

PX = 4
OPAQUE = 96
RAW = ('jpeg', 'jpg', 'png')


def detect_eyes(path):
    """The centres of the two painted eyes, left first, in the raw painting's pixels, or None."""
    gray = cv2.cvtColor(cv2.imread(path), cv2.COLOR_BGR2GRAY)
    cascades = cv2.data.haarcascades
    faces = cv2.CascadeClassifier(cascades + 'haarcascade_frontalface_default.xml').detectMultiScale(gray, 1.1, 5, minSize=(gray.shape[1] // 8,) * 2)
    if len(faces) == 0:
        return None
    x, y, w, h = max(faces, key=lambda f: f[2])
    upper = gray[y:y + h * 5 // 8, x:x + w]
    found = cv2.CascadeClassifier(cascades + 'haarcascade_eye.xml').detectMultiScale(upper, 1.05, 6, minSize=(w // 10,) * 2)
    eyes = sorted(found, key=lambda e: -e[2])[:2]
    if len(eyes) != 2:
        return None
    (ax, ay, aw, _), (bx, by, bw, _) = eyes
    pair = sorted([(x + ax + aw / 2, y + ay + aw / 2), (x + bx + bw / 2, y + by + bw / 2)])
    # Two eyes side by side: level within a third of their distance, and apart by more than an eye's width.
    (lx, ly), (rx, ry) = pair
    if abs(ly - ry) > (rx - lx) / 3 or rx - lx < max(aw, bw):
        return None
    return [list(pair[0]), list(pair[1])]


def cut_edges(alpha, scale, dx, dy, arch_rows):
    """The painting's own edges that show inside the arch once mapped, where the figure runs off the painting: the
    niche would show it cut straight there. The niche's bottom is not the arch's, so a cut on it never shows."""
    a = numpy.asarray(alpha) > OPAQUE
    h, w = a.shape

    def open_at(x, y):
        # A hair above the base is the base: the growth to it ends there, give or take the float.
        row = arch_rows[int(y)] if 0 <= y < len(arch_rows) - 1 - 1e-6 else None
        return row is not None and row[0] < x < row[1]

    shown = []
    for side, col, x in (('left', 0, dx), ('right', w - 1, dx + w * scale)):
        if any(open_at(x, dy + r * scale) for r in numpy.nonzero(a[:, col])[0]):
            shown.append(side)
    for side, row, y in (('top', 0, dy), ('bottom', h - 1, dy + h * scale)):
        if any(open_at(dx + c * scale, y) for c in numpy.nonzero(a[row, :])[0]):
            shown.append(side)
    return shown


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    work = os.path.abspath(sys.argv[1])
    with open(os.path.join(work, 'portrait-set.json')) as f:
        ps = json.load(f)
    by_hand = {}
    if os.path.exists(os.path.join(work, 'eyes.json')):
        with open(os.path.join(work, 'eyes.json')) as f:
            by_hand = json.load(f)
    vx, vy, vw, vh = ps['viewBox']
    out_dir = os.path.join(work, 'out')
    os.makedirs(out_dir, exist_ok=True)
    report = {}
    for stage in ps['stages']:
        raw = next((os.path.join(work, 'in', f'{stage}.{ext}') for ext in RAW if os.path.exists(os.path.join(work, 'in', f'{stage}.{ext}'))), None)
        if raw is None:
            continue
        eyes = by_hand.get(stage) or detect_eyes(raw)
        if eyes is None:
            sys.exit(f'{stage}: the painted eyes were not found; give them in {os.path.join(work, "eyes.json")}')
        (plx, ply), (prx, pry) = eyes
        (dlx, dly), (drx, dry) = ps['eyes'][stage]
        # Units per raw pixel, and where the raw painting's corner lands, in the niche's units.
        scale = ((drx - dlx) ** 2 + (dry - dly) ** 2) ** 0.5 / ((prx - plx) ** 2 + (pry - ply) ** 2) ** 0.5
        dx = (dlx + drx) / 2 - scale * (plx + prx) / 2
        dy = (dly + dry) / 2 - scale * (ply + pry) / 2
        cut = key(Image.open(raw))
        # A figure that runs off the painting's bottom must reach the niche's base, or the niche shows it cut
        # straight above it: such a painting grows around the eyes' centre just enough, and the report says how much.
        mid_x, mid_y = (dlx + drx) / 2, (dly + dry) / 2
        grown = 1.0
        bottom = dy + scale * cut.height
        if bottom < vy + vh and (numpy.asarray(cut.getchannel('A'))[-1] > OPAQUE).any():
            grown = (vy + vh - mid_y) / (bottom - mid_y)
            scale *= grown
            dx = mid_x - scale * (plx + prx) / 2
            dy = mid_y - scale * (ply + pry) / 2
        size = (round(cut.width * scale * PX), round(cut.height * scale * PX))
        scaled = cut.convert('RGBa').resize(size, Image.LANCZOS).convert('RGBA')
        frame = Image.new('RGBA', (round(vw * PX), round(vh * PX)), (0, 0, 0, 0))
        # A plain paste into the empty frame: it keeps the alpha as it is, and clips what falls outside.
        at = (round((dx - vx) * PX), round((dy - vy) * PX))
        frame.paste(scaled, at)
        # Grown to the base, it may still end a pixel short of it from the rounding: its last row goes down.
        end = at[1] + scaled.height
        if grown != 1.0 and end < frame.height:
            last = frame.crop((0, end - 1, frame.width, end))
            for y in range(end, frame.height):
                frame.paste(last, (0, y))
        png = os.path.join(out_dir, f'portrait-{stage}.png')
        webp = os.path.join(out_dir, f'portrait-{stage}.webp')
        frame.save(png)
        subprocess.run([cwebp(), '-quiet', '-q', '85', '-alpha_q', '90', png, '-o', webp], check=True)
        os.remove(png)
        shown = cut_edges(cut.getchannel('A'), scale, dx, dy, ps['archRows'])
        report[stage] = {
            'raw': os.path.basename(raw),
            'eyes': [[round(v, 1) for v in e] for e in eyes],
            'eyesFrom': 'eyes.json' if stage in by_hand else 'detected',
            'width': round(scale * cut.width / vw, 4),
            'grownToBase': round(grown, 4),
            'shift': [round(dx, 2), round(dy, 2)],
            'cutEdges': shown,
        }
        warn = f'  WARNING: the painting\'s edge shows inside the arch ({", ".join(shown)})' if shown else ''
        print(f'{stage:12} eyes {report[stage]["eyesFrom"]:9} width {report[stage]["width"]:.3f} shift ({dx:6.2f}, {dy:6.2f}) {f" grown x{grown:.3f} to the base" if grown != 1.0 else ""} -> {os.path.relpath(webp, work)}{warn}')
    with open(os.path.join(work, 'report.json'), 'w') as f:
        json.dump(report, f, indent=1)
    if not report:
        sys.exit(f'No painting in {os.path.join(work, "in")}: name them <stage>.jpeg after portrait-set.json\'s stages.')


if __name__ == '__main__':
    main()
