"""Make a Maestro recording (startRecording) ready for cut.py: the website's Mark mistakes film.

    python3 scripts/site-clips/film.py <recording.mp4> <out.mp4> --scheme light|dark [--keep-bar]

The recording is an E2E build's (1206x2622, variable frame rate: a frame only when the screen changes, and simctl repeats
a timestamp now and then). This makes it a steady 30 fps at the site's 600x1304 as cut.py does (cfr_of: each frame shown
until ffprobe's time for the next; read with ffmpeg's own times, the remembered mistake's card fell out of the cut), puts the slideshow's 9:41 status bar over the test clock's (as
recite.py does for the stills) and paints out the E2E build's clock line at the foot. Then segments.py cuts it:
    python3 scripts/site-clips/segments.py <out.mp4> <dir> mistakes --seg A-B ...
"""
import argparse
import os
import subprocess
import sys
import tempfile

from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cut  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SLIDES = os.path.join(ROOT, 'docs', 'assets', 'img', 'slides')
SIZE = (600, 1304)
BAR = 72  # the status bar's rows at 600 wide (recite.py)
LINE = 1282  # the E2E clock line's first row at 600 wide (recite.py)
BAR_FROM = {'light': 'activity-light.webp', 'dark': 'search-dark.webp'}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src'); ap.add_argument('out')
    ap.add_argument('--scheme', choices=['light', 'dark'], required=True)
    ap.add_argument('--keep-bar', action='store_true',
                    help="keep the recording's own status bar (a capture run that overrides it to 9:41 with a plain battery)")
    a = ap.parse_args()
    ground = (255, 255, 255) if a.scheme == 'light' else (0, 0, 0)
    bar = Image.open(os.path.join(SLIDES, BAR_FROM[a.scheme])).convert('RGB').crop((0, 0, SIZE[0], BAR))
    bar = bar.point(lambda v: 255 if v >= 248 else v) if a.scheme == 'light' else bar.point(lambda v: 0 if v <= 6 else v)
    over = Image.new('RGBA', SIZE, (0, 0, 0, 0))
    if not a.keep_bar:
        over.paste(bar, (0, 0))
    over.paste(ground + (255,), (0, LINE, SIZE[0], SIZE[1]))
    with tempfile.TemporaryDirectory() as tmp:
        png = os.path.join(tmp, 'over.png')
        over.save(png)
        cfr = cut.cfr_of(a.src)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', cfr, '-i', png, '-filter_complex',
                        f'[0:v]scale={SIZE[0]}:{SIZE[1]}:flags=lanczos,setsar=1[v];[v][1:v]overlay=0:0',
                        '-an', '-c:v', 'libx264', '-crf', '12', '-preset', 'medium', '-pix_fmt', 'yuv420p', a.out], check=True)


if __name__ == '__main__':
    main()
