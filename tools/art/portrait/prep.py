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
6. Finds the painted lantern's glass and writes its light at night, out/portrait-<stage>-lamp.webp, in the same box:
   the glass lit warm, keeping its brushwork, and a soft halo around it (portrait-lantern S1). Each painter hangs the
   lantern elsewhere, so it is found per painting: in the upper left, left of the face, the brightest panes that
   stand out most from what surrounds them (the lantern's dark frame), grown to the whole glass inside that frame.
   WORK_DIR/lamps.json, {"<stage>": [x, y]} in the niche's units (the out file's pixels / 4), makes the search look
   only around that point; {"<stage>": null} writes no light for the stage. probe/lamp-<stage>.png shows the light
   over the darkened portrait, to check it.
7. Prepares the raised hands painted with the object they hold up (portrait-lantern-hand S2): in/hand-<skill>.(jpeg|
   jpg|png) for each skill portrait-set.json's hands list, on flat green. Each is keyed and laid in the hand's frame
   as it was painted from its guide: its width on the frame's width, its bottom, where the sleeve runs off, on the
   frame's bottom, behind the level medallion, and shifted sideways so that the sleeve's centre there lies on the drawn
   sleeve's. (The portraits showed a painter keeps a guide's scale well, within about 12%, and moves things more.)
   Writes out/portrait-hand-<skill>.webp, HAND_PX pixels per unit of the frame (256 x 384), and probe/hand-<skill>.png,
   the hand over the runner's prepared portrait as the niche lays it. The report gives the painted box against the
   drawn one and warns when the painting leaves the frame at a side, where it is cut.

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
# Where the lantern is looked for, in the niche's units: above the shoulders and left of the face, whose left eye the
# mapping lays at x 43 (portrait-set.json's eyes).
LAMP_SEARCH = (0, 0, 35, 70)
# Around a point given in lamps.json, how far the search reaches.
LAMP_NEAR = 6
# The halo's radius in the niche's units, and its colour: the dark theme's lamp (--dromos-scene-lamp). Its opacity
# falls as the painted walker's glow does (FigureShading's lamp gradient): 0.7 at the glass, 0.22 at 45%, none at the edge.
HALO_R = 14
HALO = (246, 198, 106)
# The glass lit: its painted colour, warmed and brightened.
LIT = (1.04, 0.95, 0.74)
# The raised hand's pixels per unit of its frame (HAND_FRAME of BustBody.tsx).
HAND_PX = 8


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


def find_glass(frame, near=None):
    """The lantern's glass in the prepared frame (an RGBA array, PX pixels per unit), as a mask, or None.

    Among the brightest opaque pixels of the search box, the pane that stands out most from its ring (glass inside a
    dark frame, where a highlight of hair or skin sits among light pixels), with the panes beside it, grown through
    the light pixels joined to them up to the frame."""
    rgb, alpha = frame[..., :3].astype(float), frame[..., 3]
    lum = rgb @ [0.3, 0.6, 0.1]
    x0, y0, x1, y1 = LAMP_SEARCH if near is None else (near[0] - LAMP_NEAR, near[1] - LAMP_NEAR, near[0] + LAMP_NEAR, near[1] + LAMP_NEAR)
    box = numpy.zeros(alpha.shape, bool)
    box[max(0, round(y0 * PX)):max(0, round(y1 * PX)), max(0, round(x0 * PX)):max(0, round(x1 * PX))] = True
    solid = box & (alpha > 230)
    if solid.sum() < 50:
        return None
    top = numpy.percentile(lum[solid], 98)
    n, labels, stats, centres = cv2.connectedComponentsWithStats((solid & (lum >= top - 10)).astype(numpy.uint8), 8)
    panes = []
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] < 12:
            continue
        pane = (labels == i).astype(numpy.uint8)
        ring = (cv2.dilate(pane, numpy.ones((7, 7), numpy.uint8)) > 0) & (pane == 0) & (alpha > 230)
        if ring.any():
            panes.append((lum[pane > 0].mean() - lum[ring].mean(), i, centres[i]))
    if not panes:
        return None
    panes.sort(key=lambda p: -p[0])
    best, _, at = panes[0]
    seed = numpy.isin(labels, [i for score, i, c in panes if numpy.hypot(*(c - at)) < 4 * PX and score > 0.6 * best])
    ys, xs = numpy.nonzero(seed)
    m = 3 * PX
    near_seed = numpy.zeros(alpha.shape, bool)
    near_seed[max(0, ys.min() - m):ys.max() + m + 1, max(0, xs.min() - m):xs.max() + m + 1] = True
    _, grown = cv2.connectedComponents((solid & near_seed & (lum >= 0.72 * top)).astype(numpy.uint8), connectivity=4)
    return numpy.isin(grown, numpy.unique(grown[seed]))


def lamp_light(frame, glass):
    """The lantern's light over the frame: the glass lit, over a halo around it; and the glass's centre in units."""
    h, w = glass.shape
    ys, xs = numpy.nonzero(glass)
    cx, cy = xs.mean(), ys.mean()
    yy, xx = numpy.mgrid[0:h, 0:w]
    halo = numpy.interp(numpy.hypot(xx - cx, yy - cy) / (HALO_R * PX), [0, 0.45, 1], [0.7, 0.22, 0])
    lit = cv2.GaussianBlur(cv2.dilate(glass.astype(numpy.float32), numpy.ones((3, 3), numpy.uint8)), (0, 0), 1.2) * 0.85
    glow = numpy.clip(frame[..., :3].astype(float) * LIT, 0, 255)
    a = lit + halo * (1 - lit)
    rgb = (glow * lit[..., None] + numpy.array(HALO, float) * (halo * (1 - lit))[..., None]) / numpy.maximum(a, 1e-6)[..., None]
    light = numpy.dstack([rgb, a * 255]).clip(0, 255).round().astype(numpy.uint8)
    return Image.fromarray(light, 'RGBA'), (cx / PX, cy / PX)


def webp(image, path):
    png = path[:-len('.webp')] + '.png'
    image.save(png)
    subprocess.run([cwebp(), '-quiet', '-q', '85', '-alpha_q', '90', png, '-o', path], check=True)
    os.remove(png)


def raw_of(work, name):
    return next((os.path.join(work, 'in', f'{name}.{ext}') for ext in RAW if os.path.exists(os.path.join(work, 'in', f'{name}.{ext}'))), None)


def hand(work, skill, hands, out_dir, probe_dir):
    """Prepares one raised hand painting into the hand's frame, or None without its raw painting."""
    raw = raw_of(work, f'hand-{skill}')
    if raw is None:
        return None
    fx, fy, fw, fh = hands['frame']
    drawn = hands['skills'][skill]
    bottom = drawn['sleeve'][1]
    cut = key(Image.open(raw))
    alpha = numpy.asarray(cut.getchannel('A')) > OPAQUE
    rows = numpy.nonzero(alpha.any(axis=1))[0]
    if len(rows) == 0:
        sys.exit(f'{skill}: nothing left of {raw} once keyed')
    ptop, pbottom = rows[0], rows[-1] + 1
    # The sleeve's centre where it leaves the painting: the middle of what is opaque along its last rows.
    band = alpha[max(ptop, pbottom - max(4, (pbottom - ptop) // 50)):pbottom]
    cols = numpy.nonzero(band.any(axis=0))[0]
    sleeve_x = (cols[0] + cols[-1] + 1) / 2
    scale = fw / cut.width
    dx = drawn['sleeve'][0] - scale * sleeve_x
    dy = bottom - scale * pbottom
    size = (round(cut.width * scale * HAND_PX), round(cut.height * scale * HAND_PX))
    scaled = cut.convert('RGBa').resize(size, Image.LANCZOS).convert('RGBA')
    frame = Image.new('RGBA', (round(fw * HAND_PX), round(fh * HAND_PX)), (0, 0, 0, 0))
    frame.paste(scaled, (round((dx - fx) * HAND_PX), round((dy - fy) * HAND_PX)))
    out = os.path.join(out_dir, f'portrait-hand-{skill}.webp')
    webp(frame, out)
    cols_all = numpy.nonzero(alpha.any(axis=0))[0]
    left, right = dx + scale * cols_all[0], dx + scale * (cols_all[-1] + 1)
    top, bottom = dy + scale * ptop, dy + scale * pbottom
    cut_at = [side for side, off in (('left', left < fx - 1e-6), ('right', right > fx + fw + 1e-6), ('top', top < fy - 1e-6)) if off]
    # The probe: the runner's portrait as the niche lays it, 4 px per unit, with the hand at its place.
    portrait = os.path.join(out_dir, 'portrait-runner.webp')
    if os.path.exists(portrait) and 'place' in hands:
        ox, oy, k = hands['place']
        probe = Image.new('RGBA', Image.open(portrait).size, (207, 227, 232, 255))
        probe.alpha_composite(Image.open(portrait).convert('RGBA'))
        placed = frame.resize((round(fw * k * PX), round(fh * k * PX)), Image.LANCZOS)
        layer = Image.new('RGBA', probe.size, (0, 0, 0, 0))
        layer.paste(placed, (round((ox + fx * k) * PX), round((oy + fy * k) * PX)))
        probe.alpha_composite(layer)
        probe.convert('RGB').save(os.path.join(probe_dir, f'hand-{skill}.png'))
    return {
        'raw': os.path.basename(raw),
        'unitsPerPx': round(scale, 5),
        'box': [round(float(v), 2) for v in (left, top, right, bottom)],
        'drawnBox': [round(v, 2) for v in (drawn['box'][0], drawn['box'][1], drawn['box'][0] + drawn['box'][2], drawn['box'][1] + drawn['box'][3])],
        'cutAt': cut_at,
        'out': os.path.relpath(out, work),
    }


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
    lamps = {}
    if os.path.exists(os.path.join(work, 'lamps.json')):
        with open(os.path.join(work, 'lamps.json')) as f:
            lamps = json.load(f)
    vx, vy, vw, vh = ps['viewBox']
    out_dir = os.path.join(work, 'out')
    probe_dir = os.path.join(work, 'probe')
    os.makedirs(out_dir, exist_ok=True)
    os.makedirs(probe_dir, exist_ok=True)
    report = {}
    for stage in ps['stages']:
        raw = raw_of(work, stage)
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
        out = os.path.join(out_dir, f'portrait-{stage}.webp')
        webp(frame, out)
        lamp_out = os.path.join(out_dir, f'portrait-{stage}-lamp.webp')
        if os.path.exists(lamp_out):
            os.remove(lamp_out)
        lamp = None
        if not (stage in lamps and lamps[stage] is None):
            pixels = numpy.asarray(frame)
            glass = find_glass(pixels, lamps.get(stage))
            if glass is not None:
                light, lamp = lamp_light(pixels, glass)
                webp(light, lamp_out)
                probe = Image.new('RGBA', frame.size, (34, 38, 56, 255))
                probe.alpha_composite(Image.fromarray(numpy.dstack([(pixels[..., :3] * 0.4).astype(numpy.uint8), pixels[..., 3]]), 'RGBA'))
                probe.alpha_composite(light)
                probe.convert('RGB').save(os.path.join(probe_dir, f'lamp-{stage}.png'))
        shown = cut_edges(cut.getchannel('A'), scale, dx, dy, ps['archRows'])
        report[stage] = {
            'raw': os.path.basename(raw),
            'eyes': [[round(v, 1) for v in e] for e in eyes],
            'eyesFrom': 'eyes.json' if stage in by_hand else 'detected',
            'width': round(scale * cut.width / vw, 4),
            'grownToBase': round(grown, 4),
            'shift': [round(dx, 2), round(dy, 2)],
            'cutEdges': shown,
            'lamp': None if lamp is None else [round(v, 1) for v in lamp],
            'lampFrom': 'lamps.json' if stage in lamps else 'detected',
        }
        warn = f'  WARNING: the painting\'s edge shows inside the arch ({", ".join(shown)})' if shown else ''
        if lamp is None and stage not in lamps:
            warn += f'  WARNING: no lantern found; give it in {os.path.join(work, "lamps.json")}'
        lit = '' if lamp is None else f', lamp at ({lamp[0]:.1f}, {lamp[1]:.1f})'
        print(f'{stage:12} eyes {report[stage]["eyesFrom"]:9} width {report[stage]["width"]:.3f} shift ({dx:6.2f}, {dy:6.2f}) {f" grown x{grown:.3f} to the base" if grown != 1.0 else ""} -> {os.path.relpath(out, work)}{lit}{warn}')
    hands = ps.get('hands', {'skills': {}})
    for skill in hands['skills']:
        done = hand(work, skill, hands, out_dir, probe_dir)
        if done is None:
            continue
        report[f'hand-{skill}'] = done
        warn = f'  WARNING: the painting leaves the hand\'s frame ({", ".join(done["cutAt"])})' if done['cutAt'] else ''
        print(f'{"hand-" + skill:12} box {done["box"]} (drawn {done["drawnBox"]}) -> {done["out"]}{warn}')
    with open(os.path.join(work, 'report.json'), 'w') as f:
        json.dump(report, f, indent=1)
    if not report:
        sys.exit(f'No painting in {os.path.join(work, "in")}: name them <stage>.jpeg and hand-<skill>.jpeg after portrait-set.json.')


if __name__ == '__main__':
    main()
