#!/usr/bin/env python3
"""Cuts a painted figure out of its flat green (#00FF00) background, for the walker's stages and the portraits.

    python3 -I tools/art/keying/key_green.py RAW.jpeg OUT.png

Alpha comes from how much green exceeds the brighter of red and blue (fully opaque up to 30 levels of excess,
fully clear from 110), the green spill is clamped to the brighter of red and blue, and the result is cropped
to the figure and its staff. Prints the crop box and size. Needs Pillow.

`key(image)` is the same cut without the crop, for the tools that import it (portrait/prep.py).
"""
import sys

from PIL import Image, ImageChops

LO, HI = 30, 110


def key(im):
    """The RGBA cut of an image on flat green, the same size as the image."""
    r, g, b = im.convert('RGB').split()
    mx = ImageChops.lighter(r, b)
    excess = ImageChops.subtract(g, mx)
    alpha = excess.point(lambda v: 255 if v <= LO else 0 if v >= HI else round(255 * (HI - v) / (HI - LO)))
    return Image.merge('RGBA', (r, ImageChops.darker(g, mx), b, alpha))


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    cut = key(Image.open(sys.argv[1]))
    box = cut.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
    cut = cut.crop(box)
    cut.save(sys.argv[2])
    print('box', box, 'size', cut.size)
