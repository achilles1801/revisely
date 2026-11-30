#!/usr/bin/env python3
"""Al-Husary's word times (murattal), for Hear it to play a phrase of an ayah (RECITE-36): src/data/wordTimesHusary.dat.

  python3 scripts/build-word-times.py <folder of <surah>.json>

Each <surah>.json is quran.com's list of ayat for recitation 6 ("verse_key", "segments": [[word - 1, word, start ms, end ms], ...];
api.quran.com/api/v4/recitations/6/by_chapter/<surah>?fields=segments). The same recording as everyayah.com's
Husary_64kbps, which the app streams. One line an ayah, in the mushaf's order, two hex digits a byte: for each word the
silence before it and its length, in steps of 20 ms (255 means 255 steps and more to come). An empty line: no times for
every word of the ayah, so Hear it plays the whole ayah.
"""
import json
import sys
from pathlib import Path

STEP = 20
COUNTS = [7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128, 111, 110, 98, 135, 112, 78, 118, 64, 77, 227, 93, 88, 69, 60, 34, 30, 73, 54, 45, 83, 182, 88, 75, 85, 54, 53, 89, 59, 37, 35, 38, 29, 18, 45, 60, 49, 62, 55, 78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12, 12, 30, 52, 52, 44, 28, 28, 20, 56, 40, 31, 50, 40, 46, 42, 29, 19, 36, 25, 22, 17, 19, 26, 30, 20, 15, 21, 11, 8, 8, 19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6]


def put(out, steps):
    while steps >= 255:
        out.append(255)
        steps -= 255
    out.append(steps)


def main(folder):
    root = Path(__file__).resolve().parent.parent
    verses = [v.split(' ') for v in json.loads((root / 'src/data/quranWords.dat').read_text())['uthmani']]
    times = {}
    for f in sorted(Path(folder).glob('[0-9][0-9][0-9].json')):
        for a in json.loads(f.read_text()):
            times[a['verse_key']] = a.get('segments') or []
    lines, have, at = [], 0, 0
    for s, n in enumerate(COUNTS, 1):
        for a in range(1, n + 1):
            words = len(verses[at])
            at += 1
            seg = {}
            for g in times.get(f'{s}:{a}', []):
                nums = [int(v) for v in g if str(v).lstrip('-').isdigit()]
                if len(nums) == 4:
                    seg.setdefault(nums[0], (nums[2], nums[3]))
            ok = len(seg) == words and all(k in seg for k in range(words)) and all(seg[k][0] <= seg[k][1] for k in seg)
            ok = ok and all(seg[k][0] <= seg[k + 1][0] for k in range(words - 1))
            if not ok:
                lines.append('')
                continue
            out, end = bytearray(), 0
            for k in range(words):
                start, stop = round(seg[k][0] / STEP), round(seg[k][1] / STEP)
                start = max(start, end)
                stop = max(stop, start)
                put(out, start - end)
                put(out, stop - start)
                end = stop
            lines.append(out.hex())
            have += 1
    out_file = root / 'src/data/wordTimesHusary.dat'
    out_file.write_text('\n'.join(lines) + '\n')
    print(f'{have} of {len(lines)} ayat have times; {out_file.stat().st_size // 1024} KB')


main(sys.argv[1])
