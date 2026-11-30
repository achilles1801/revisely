#!/usr/bin/env python3
"""Every letter a mark's card can draw, as a phone drew it: none cut, none outside its box (RECITE-37).

Flow 30's board (src/lib/e2e/MarkCardBoard) draws each letter with each sign in a box like a card's, at the card's largest and
smallest sizes. This finds the boxes in the flow's screenshots and measures the ink in each: it must lie inside its box with a
pixel to spare, and be as tall and as wide as the font's own outlines say (HarfBuzz on the app's Amiri), so a line that
clipped a haraka, or a letter's tail past its box, shows as ink too short, or on the edge, or between the boxes.

  gh run download <run> -p 'e2e-*-screens-*' -D shots
  python3 -m venv v && v/bin/pip install pillow numpy scipy fonttools uharfbuzz
  v/bin/python scripts/verify/mark-card-letters.py shots/e2e-ios-screens-…  [--platform ios|android]
"""
import glob
import json
import os
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
import uharfbuzz as hb
from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent.parent
FONT = str(ROOT / "assets/fonts/Amiri-Regular.ttf")
BOX = (0x20, 0x40, 0xC0)
SIZES = [36, 23]
BOWLS = "عغجحخم"
# As MarkSides: the line's room above and below the baseline, and the box's padding.
ABOVE, BELOW, PAD = 1.42, 0.66, 6
# Pixels: the two engines' outlines differ a little, and edges are smoothed.
TOLERANCE = 3


def letters():
    base = "ءأإؤئابةتثجحخدذرزسشصضطظعغفقكلمنهوىي"
    har = ["َ", "ُ", "ِ", "ً", "ٌ", "ٍ"]
    never = "\u0623\u0625\u0624\u0626\u0627"  # an alif, and a hamza on its seat, are never doubled
    out = [l + s for l in base for s in har + [chr(0x652)] + ([] if l in never else [chr(0x651) + h for h in har])]
    return [x + "‍" if x[0] in BOWLS else x for x in out]


tt = TTFont(FONT)
glyphs, order, upm = tt.getGlyphSet(), tt.getGlyphOrder(), tt["head"].unitsPerEm
face = hb.Face(hb.Blob.from_file_path(FONT))
cache = {}


def outline(g):
    if g not in cache:
        p = BoundsPen(glyphs)
        glyphs[g].draw(p)
        cache[g] = p.bounds
    return cache[g]


def ink(text):
    """Above and below the baseline, and the width of the ink, as shares of the size."""
    font = hb.Font(face)
    b = hb.Buffer()
    b.add_str(text)
    b.direction, b.script, b.language = "rtl", "Arab", "ar"
    hb.shape(font, b)
    x, box = 0, [1e9, 1e9, -1e9, -1e9]
    for i, p in zip(b.glyph_infos, b.glyph_positions):
        q = outline(order[i.codepoint])
        if q:
            box = [min(box[0], x + p.x_offset + q[0]), min(box[1], p.y_offset + q[1]), max(box[2], x + p.x_offset + q[2]), max(box[3], p.y_offset + q[3])]
        x += p.x_advance
    return box[3] / upm, -box[1] / upm, (box[2] - box[0]) / upm


def boxes(im):
    """The boxes' rectangles, row by row, left to right."""
    d = np.abs(im.astype(int) - np.array(BOX)).sum(axis=2)
    lab, n = ndimage.label(ndimage.binary_closing(d < 60, iterations=2))
    out = []
    for s in ndimage.find_objects(lab):
        h, w = s[0].stop - s[0].start, s[1].stop - s[1].start
        if h > 60 and w > 40:
            out.append((s[0].start, s[0].stop, s[1].start, s[1].stop))
    out.sort(key=lambda r: (round(r[0] / 20), r[2]))
    return out


def main():
    folder = sys.argv[1]
    shots = sorted(glob.glob(f"{folder}/**/30-letters-*.png", recursive=True), key=lambda p: int(re.search(r"-(\d+)\.png$", p).group(1)))
    if not shots:
        sys.exit(f"no 30-letters-*.png under {folder}")
    want = letters()
    pages = []
    for p in shots:
        im = np.asarray(Image.open(p).convert("RGB"))
        pages.append((p, im, boxes(im)))
    # Two passes over the letters: the larger size's boxes first.
    tall = [np.median([b[1] - b[0] for b in bs]) if bs else 0 for _, _, bs in pages]
    split = next((i for i in range(1, len(pages)) if tall[i] < 0.8 * tall[0]), len(pages))
    bad, seen = [], 0
    for size, part in ((SIZES[0], pages[:split]), (SIZES[1], pages[split:])):
        todo = list(want)
        for path, im, bs in part:
            scale = np.median([b[1] - b[0] for b in bs]) / ((ABOVE + BELOW) * size + 2 * PAD)
            white = im.astype(int).min(axis=2) > 120
            inside = np.zeros(white.shape, bool)
            for y0, y1, x0, x1 in bs:
                inside[y0:y1, x0:x1] = True
                if not todo:
                    break
                text = todo.pop(0)
                seen += 1
                tile = white[y0:y1, x0:x1]
                ys, xs = np.nonzero(tile)
                name = " ".join(f"{ord(c):04X}" for c in text)
                if not ys.size:
                    bad.append((size, name, "nothing drawn", path))
                    continue
                a, b, w = ink(text)
                top, bottom, left, right = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
                if top < 1 or bottom > tile.shape[0] - 1 or left < 1 or right > tile.shape[1] - 1:
                    bad.append((size, name, f"on its box's edge ({top}, {tile.shape[0] - bottom}, {left}, {tile.shape[1] - right})", path))
                for what, got, exp in (("height", bottom - top, (a + b) * size * scale), ("width", right - left, w * size * scale)):
                    if abs(got - exp) > TOLERANCE + 0.02 * exp:
                        bad.append((size, name, f"{what} {got} px, the outlines say {exp:.0f}", path))
            # Between the boxes, above the foot: nothing.
            if bs:
                last = max(b[1] for b in bs)
                first = min(b[0] for b in bs)
                out = white.copy()
                out[inside] = False
                out[: first - 4] = False
                out[last + 4 :] = False
                if out.sum() > 12:
                    bad.append((size, "", f"{int(out.sum())} px of ink between the boxes", path))
        if todo:
            bad.append((size, "", f"{len(todo)} letters not found in the screenshots", ""))
    print(f"{len(shots)} screenshots, {seen} letters measured ({len(want)} at each of {SIZES} pt): {len(bad)} wrong")
    for b in bad[:30]:
        print("  ", *b)
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
