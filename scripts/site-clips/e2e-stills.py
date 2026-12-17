"""Turn E2E captures (takeScreenshot, 1206x2622 from an iPhone 17 Pro simulator) into the site's 600x1304 WebP phones.

    python3 scripts/site-clips/e2e-stills.py <screenshots dir> <out root> <capture name>=<site path> [...]

e.g. home-indigo-light=img/slides/fan-indigo-light.webp writes <out root>/img/slides/fan-indigo-light.webp from the capture
named home-indigo-light.png anywhere under <screenshots dir>. The captures already have a 9:41 status bar (the capture
runs override it); the E2E build's clock line at the very bottom ("e2e 2026-12-17 09:41 America/Chicago") is painted
over with the row above it, as recite.py paints it with the ground. Nothing else is changed.
"""
import glob
import os
import sys

from PIL import Image

SIZE = (600, 1304)
LINE = 1282  # the E2E clock line's first row at 600 wide (recite.py)


def main():
    src, out, pairs = sys.argv[1], sys.argv[2], sys.argv[3:]
    for pair in pairs:
        name, rel = pair.split('=', 1)
        found = sorted(glob.glob(os.path.join(src, '**', name + '.png'), recursive=True))
        if not found:
            raise SystemExit(f'no capture named {name}.png under {src}')
        im = Image.open(found[0]).convert('RGB').resize(SIZE, Image.LANCZOS)
        row = im.crop((0, LINE - 1, SIZE[0], LINE))
        for y in range(LINE, SIZE[1]):
            im.paste(row, (0, y))
        dest = os.path.join(out, rel)
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        im.save(dest, 'WEBP', quality=82, method=6)
        print(rel, os.path.getsize(dest) // 1024, 'KB')


if __name__ == '__main__':
    main()
