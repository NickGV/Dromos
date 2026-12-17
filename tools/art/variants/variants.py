#!/usr/bin/env python3
"""Writes smaller copies of the scene paintings, so Dromos decodes only as many pixels as a screen shows (perf S6).

  python -I tools/art/variants/variants.py ART_DIR [--dry-run]

ART_DIR is the folder of the paintings, <vault>/Dromos/Arte or a copy of it. For each scene painting of it
(`<scene>-light` and `<scene>-dark` for wall, desk, shelf, archive, shop and landscape, and `landscape-dawn` and
`landscape-dusk`, in webp, png or jpg, names in any case) that is wider than a width W of 1080, 1920 and 2560, it
writes a webp reduced to W pixels wide, beside the original:

  landscape-light.1080x338.webp     <name>.<width>x<height>.webp

The name tells Dromos the variant's size without decoding it. Dromos's matcher finds a painting by `<name>.<ext>`
exactly, so a variant is never taken for a painting; Dromos shows the smallest variant that covers what its scene
needs and the original when none does. A painting that is not wider than a width gets no variant of it, and the
walker, the portraits, the objects and the videos are never touched.

Re-runnable. A variant at least as new as its painting is left alone; one older than it is written again, and a
repainted painting of another height leaves its old variant behind: the script lists it as stale, and deleting it
is left to you. It writes only variants, never a painting or any other file. `--dry-run` lists what it would write
and writes nothing.

Needs Pillow and cwebp (CWEBP, else on PATH); a dry run needs only Pillow.
"""
import argparse
import os
import re
import shutil
import subprocess
import sys
import tempfile

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'lib'))
from binaries import cwebp  # noqa: E402

WIDTHS = (1080, 1920, 2560)
SCENES = ('wall', 'desk', 'shelf', 'archive', 'shop', 'landscape')
THEMES = ('light', 'dark')
# The landscape's light theme also paints its dawn and dusk (landscape-art S3).
EXTRA = ('landscape-dawn', 'landscape-dusk')
# The order a painting's file is chosen in when it has several, the one Dromos's matcher uses (artFileFinder).
EXTENSIONS = ('webp', 'png', 'jpg', 'jpeg')
# cwebp's quality: the paintings are soft, and a reduced copy has more detail per pixel than the original, so it
# takes a higher quality than the originals' to look as clean.
QUALITY = '80'
PAINTING = re.compile(r'^(?P<stem>[^.]+)\.(?P<ext>webp|png|jpe?g)$', re.I)
VARIANT = re.compile(r'^(?P<stem>[^.]+)\.(?P<w>\d+)x(?P<h>\d+)\.webp$', re.I)


def scene_names():
    return {f'{scene}-{theme}' for scene in SCENES for theme in THEMES} | set(EXTRA)


def paintings(folder):
    """{lowercase name: file name} of each scene painting in `folder`, the first extension in EXTENSIONS winning."""
    names = scene_names()
    chosen = {}
    for file in sorted(os.listdir(folder)):
        match = PAINTING.match(file)
        if not match or match['stem'].lower() not in names or not os.path.isfile(os.path.join(folder, file)):
            continue
        key = match['stem'].lower()
        rank = EXTENSIONS.index(match['ext'].lower())
        if key not in chosen or rank < chosen[key][0]:
            chosen[key] = (rank, file)
    return {key: file for key, (_, file) in chosen.items()}


def variant_height(width, height, target):
    return max(1, round(height * target / width))


def plan(folder):
    """Each variant to have, as (variant file name, painting file name, target width, height, state), state being
    'new', 'stale-rebuild' or 'fresh', and the stale variants left over as a list of file names."""
    out = []
    files = os.listdir(folder)
    for key, file in sorted(paintings(folder).items()):
        source = os.path.join(folder, file)
        with Image.open(source) as image:
            width, height = image.size
        stem = file.split('.')[0]
        wanted = set()
        for target in WIDTHS:
            if width <= target:
                continue
            h = variant_height(width, height, target)
            name = f'{stem}.{target}x{h}.webp'
            wanted.add(name.lower())
            path = os.path.join(folder, name)
            if not os.path.exists(path):
                state = 'new'
            elif os.path.getmtime(path) < os.path.getmtime(source):
                state = 'rebuild'
            else:
                state = 'fresh'
            out.append((name, file, target, h, state))
        for other in files:
            match = VARIANT.match(other)
            if match and match['stem'].lower() == key and other.lower() not in wanted:
                out.append((other, file, int(match['w']), int(match['h']), 'stale'))
    return out


def write(folder, name, file, target, height):
    """Reduces the painting to `target` pixels wide, with Lanczos, and writes it as webp; the file appears whole or not at all."""
    with Image.open(os.path.join(folder, file)) as image:
        image.load()
        mode = 'RGBA' if image.mode in ('RGBA', 'LA') or 'transparency' in image.info else 'RGB'
        small = image.convert(mode).resize((target, height), Image.LANCZOS)
    with tempfile.TemporaryDirectory() as scratch:
        png = os.path.join(scratch, 'variant.png')
        out = os.path.join(scratch, 'variant.webp')
        small.save(png)
        subprocess.run([cwebp(), '-quiet', '-q', QUALITY, '-m', '6', png, '-o', out], check=True)
        shutil.copyfile(out, os.path.join(folder, name + '.part'))
    os.replace(os.path.join(folder, name + '.part'), os.path.join(folder, name))


def main():
    parser = argparse.ArgumentParser(description='Writes reduced copies of the scene paintings next to them.')
    parser.add_argument('art', help='the folder of the paintings (a copy of Dromos/Arte, or Dromos/Arte itself)')
    parser.add_argument('--dry-run', action='store_true', help='list what would be written and write nothing')
    args = parser.parse_args()
    if not os.path.isdir(args.art):
        sys.exit(f'{args.art} is not a folder.')
    written = 0
    for name, file, target, height, state in plan(args.art):
        if state == 'stale':
            print(f'stale  {name}: not a size this script writes for {file} now; delete it by hand if it is left over')
        elif state == 'fresh':
            print(f'fresh  {name}')
        elif args.dry_run:
            print(f'would write  {name}  ({target}x{height} from {file}{", older than it" if state == "rebuild" else ""})')
        else:
            write(args.art, name, file, target, height)
            written += 1
            print(f'wrote  {name}  ({os.path.getsize(os.path.join(args.art, name)) // 1024} KB)')
    if not args.dry_run:
        print(f'{written} variant(s) written')


if __name__ == '__main__':
    main()
