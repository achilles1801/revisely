#!/usr/bin/env python3
"""Check that a mark's card shows its line's own ink and no other, for every line of the mushaf.

The card shows the line a mistake is on, enlarged, from the page's image (RECITE-37): the line's rows, less what
src/lib/recite/lineInk.ts covers. For every line of the 604 pages, in each image set the app shows, this lays a copy of
those covers (--js-plans checks it is the app's) over the page and looks at each ink pixel: whose it is comes from
check-hidden-page.py (same images, same owners, kept in <images>/.owners/). Any pixel that shows and isn't the line's is a
leak; any of the line's that is covered is a cut. A verse marker belongs to the line its rows are on, a quarter sign to its
quarter's first word. Only the rows a card can show are looked at: CARD_ROWS above and below the line's middle.

  /tmp/hp/bin/python scripts/check-page-line.py /tmp/mushaf                      # the images as check-hidden-page.py has them
  LINE_PLAN_OUT=/tmp/lines.json npx jest src/lib/recite/__tests__/lineInk.test.ts -t export
  /tmp/hp/bin/python scripts/check-page-line.py /tmp/mushaf --js-plans /tmp/lines.json
  /tmp/hp/bin/python scripts/check-page-line.py /tmp/mushaf --write              # rewrite src/data/lineInk.json, then check
  (--pages 2,297 some pages; --workers 2; --show 20 how many to print)

--write: hiddenInk.dat's patches hold most of what reaches into another line's rows, but not where two lines' covers share
rows (there a hidden word's own line covers it). What still shows goes into src/data/lineInk.json: per page, per rect, the line
it is hidden for, then x0, y0, x1, y1; each rect holds none of that line's own ink, in any set.

Run it after the word boxes, the page lines, hiddenInk.dat, lineInk.ts or the images change.
"""
import importlib.util
import json
import math
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("chp", ROOT / "scripts" / "check-hidden-page.py")
chp = importlib.util.module_from_spec(spec)
spec.loader.exec_module(chp)

LINE_FILE = ROOT / "src" / "data" / "lineInk.json"

# How far from the line's middle a card's strip reaches, in page units (PageLineStrip: 100 pt at 0.845 pt a unit, 58 at 0.4865).
CARD_ROWS = 62


def within(a, b):
    r = (max(a[0], b[0]), max(a[1], b[1]), min(a[2], b[2]), min(a[3], b[3]))
    return r if r[2] > r[0] and r[3] > r[1] else None


def line_covers(lines, words, ink, line, window, extra=()):
    """lib/recite/lineInk.lineCovers, the same."""
    l = next((x for x in lines if x["line"] == line), None)
    if l is None:
        return []
    band = (window[0], l["top"], window[2], l["bot"])
    covers = []
    if band[1] > window[1]:
        covers.append((window[0], window[1], window[2], band[1]))
    if band[3] < window[3]:
        covers.append((window[0], band[3], window[2], window[3]))
    of = {w: ln for w, ln, _, _ in words}
    foreign = []
    for w, kind, *r in ink:
        if of.get(w) == line:
            covers = [p for c in covers for p in chp.rect_minus(c, tuple(r))]
        elif kind == "patch":
            foreign.append(tuple(r))
    foreign += [tuple(r[1:]) for r in extra if int(r[0]) == line]
    return covers + [p for p in (within(r, band) for r in foreign) if p]


def read_extra():
    raw = json.loads(LINE_FILE.read_text()) if LINE_FILE.exists() else {}
    return {p: [tuple(f[i:i + 5]) for i in range(0, len(f), 5)] for p, f in raw.items()}


def owned_lines(own, page, flat, rows, words):
    """Each ink pixel's line: -1 no ink, -2 a surah header's or the basmala's; and which pixels two owners share."""
    lines = chp.lines_of(flat, rows)
    z = np.load(own / f"{page:03d}.npz")
    o = z["owner"]
    shared = z["shared"] if "shared" in z else np.zeros(o.shape, bool)
    s = o.shape[1] / 1024
    first, last = words[0][0], words[-1][0]
    look = np.full(last - first + 1, -1)
    for w, ln, _, _ in words:
        look[w - first] = ln
    line_at = np.full(o.shape, -1, np.int16)
    m = o >= 0
    line_at[m] = look[o[m] - first]
    my, mx, ml = marker_lines(o, lines, s)
    line_at[my, mx] = ml
    line_at[o == chp.NOT_TEXT] = -2
    return lines, o, shared, s, line_at


def window_of(l):
    mid = (l["y0"] + l["y1"]) / 2
    return (-100.0, mid - CARD_ROWS, 1124.0, mid + CARD_ROWS)


def marker_lines(o, lines, s):
    """Each verse marker pixel's line: the marker box it is in, or the nearest one's."""
    yy, xx = np.nonzero(o == chp.MARKER)
    x, y = (xx + 0.5) / s, (yy + 0.5) / s
    best = np.full(x.size, np.inf)
    own = np.full(x.size, -1)
    for l in lines:
        for m0, m1, top, bot in l["markers"]:
            d = np.maximum(0, np.maximum(m0 - x, x - m1)) + np.maximum(0, np.maximum(top - y, y - bot))
            sel = d < best
            best[sel], own[sel] = d[sel], l["line"]
    return yy, xx, own


def check(job):
    own, page, flat, rows, words, ink, extra = job
    lines, o, shared, s, line_at = owned_lines(own, page, flat, rows, words)
    leaks, cuts = [], []
    for l in lines:
        win = window_of(l)
        a, b = max(0, int(win[1] * s)), min(o.shape[0], int(np.ceil(win[3] * s)))
        sub = line_at[a:b]
        yy, xx = np.nonzero(sub != -1)
        y, x = (yy + a + 0.5) / s, (xx + 0.5) / s
        keep = (y >= win[1]) & (y <= win[3])
        yy, xx, y, x = yy[keep], xx[keep], y[keep], x[keep]
        cov = chp.covered(y, x, line_covers(lines, words, ink, l["line"], win, extra))
        mine = sub[yy, xx] == l["line"]
        sh = shared[yy + a, xx]
        for name, sel, out in (("leak", ~mine & ~cov & ~sh, leaks), ("cut", mine & cov & ~sh, cuts)):
            if not sel.any():
                continue
            mask = np.zeros(sub.shape, bool)
            mask[yy[sel], xx[sel]] = True
            lab, _ = ndimage.label(mask, structure=np.ones((3, 3)))
            for j, (sy, sx) in enumerate(ndimage.find_objects(lab)):
                here = lab[sy, sx] == j + 1
                owners = o[a:b][sy, sx][here]
                out.append(dict(page=page, line=l["line"], px=int(here.sum()), owner=int(owners[0]), of=int(sub[sy, sx][here][0]),
                                box=[round(sx.start / s, 2), round((sy.start + a) / s, 2), round(sx.stop / s, 2), round((sy.stop + a) / s, 2)]))
    return page, leaks, cuts, len(lines)


def extra_rects(job):
    """A page's rects for lineInk.json: the pixels of other lines that show in each line, clustered, each rect holding none of
    the line's own ink in any set (the pixels' box with room, else row by row, else pixel by pixel)."""
    owns, page, flat, rows, words, ink = job
    sets = [owned_lines(own, page, flat, rows, words) for own in owns]
    out, unresolved = [], []
    E = 0.003
    fl = lambda v: math.floor((v - 1e-4) * 100) / 100
    ce = lambda v: math.ceil((v + 1e-4) * 100) / 100
    for l in sets[0][0]:
        win = window_of(l)
        pts, mine = [], []
        for lines, o, shared, s, line_at in sets:
            a, b = max(0, int(win[1] * s)), min(o.shape[0], int(np.ceil(win[3] * s)))
            sub = line_at[a:b]
            yy, xx = np.nonzero(sub != -1)
            y, x = (yy + a + 0.5) / s, (xx + 0.5) / s
            own = sub[yy, xx] == l["line"]
            mine.append((x[own | shared[yy + a, xx]], y[own | shared[yy + a, xx]]))
            keep = ~own & ~shared[yy + a, xx] & (y >= win[1]) & (y <= win[3])
            cov = chp.covered(y[keep], x[keep], line_covers(lines, words, ink, l["line"], win))
            pts += [(u, v, 0.5 / s) for u, v in zip(x[keep][~cov], y[keep][~cov])]
        if not pts:
            continue
        mx, my = np.concatenate([m[0] for m in mine]), np.concatenate([m[1] for m in mine])

        def clash(r):
            return bool(((mx >= r[0] - E) & (mx <= r[2] + E) & (my >= r[1] - E) & (my <= r[3] + E)).any())

        q = np.array(sorted(set(pts)))
        lab = -np.ones(len(q), int)
        c = 0
        for i in range(len(q)):
            if lab[i] >= 0:
                continue
            lab[i], stack = c, [i]
            while stack:
                j = stack.pop()
                for k in np.nonzero((np.abs(q[:, :2] - q[j, :2]).max(axis=1) <= 1.6) & (lab < 0))[0]:
                    lab[k] = c
                    stack.append(k)
            c += 1

        def put(group):
            for m in (float(group[:, 2].max()), 0.15, 0.05, 0.0):
                r = (fl(group[:, 0].min() - m), fl(group[:, 1].min() - m), ce(group[:, 0].max() + m), ce(group[:, 1].max() + m))
                if not clash(r):
                    out.append((l["line"], *r))
                    return True
            return False

        for ci in range(c):
            cq = q[lab == ci]
            if put(cq):
                continue
            for yv in np.unique(cq[:, 1]):
                row = cq[cq[:, 1] == yv]
                if put(row):
                    continue
                unresolved += [(page, l["line"], round(float(p[0]), 2), round(float(p[1]), 2)) for p in row if not put(p[None, :])]
    return page, out, unresolved


def main():
    root = Path(sys.argv[1])
    workers = int(chp.arg("--workers", 2))
    pages = [int(v) for v in chp.arg("--pages").split(",")] if chp.arg("--pages") else list(range(1, 605))
    show = int(chp.arg("--show", 12))
    lines, rows, per, _ = chp.load()
    ink = chp.read_ink(chp.INK_FILE, per)
    if "--write" in sys.argv:
        done, left = {}, []
        owns = [root / ".owners" / st for st in chp.SETS]
        with ProcessPoolExecutor(max_workers=workers) as ex:
            for p, r, u in ex.map(extra_rects, [(owns, p, lines[str(p)], rows.get(str(p), []), per[p], ink.get(str(p), [])) for p in pages]):
                left += u
                if r:
                    done[str(p)] = [int(v) if v == int(v) else v for x in r for v in x]
        LINE_FILE.write_text(json.dumps(done, separators=(",", ":")) + "\n")
        print(f"wrote {LINE_FILE.relative_to(ROOT)}: {sum(len(v) // 5 for v in done.values())} rects on {len(done)} pages; "
              f"{len(left)} points no rect can hold alone {left[:6]}")
    extra = read_extra()
    if chp.arg("--js-plans"):
        js = json.loads(Path(chp.arg("--js-plans")).read_text())
        bad = 0
        for p in pages:
            ls = chp.lines_of(lines[str(p)], rows.get(str(p), []))
            for l in ls:
                a = sorted(tuple(round(v, 3) for v in c) for c in line_covers(ls, per[p], ink.get(str(p), []), l["line"], window_of(l), extra.get(str(p), [])))
                b = sorted(tuple(round(v, 3) for v in c) for c in js[str(p)][str(l["line"])])
                if len(a) != len(b) or any(max(abs(u - v) for u, v in zip(x, y)) > 2e-3 for x, y in zip(a, b)):
                    bad += 1
                    if bad <= 3:
                        print(f"the copy of the covers differs from the app's on page {p}, line {l['line']}")
        if bad:
            sys.exit(1)
        print(f"the copy of the covers matches the app's ({len(pages)} pages)")
    failed = False
    for st in chp.SETS:
        own = root / ".owners" / st
        with ProcessPoolExecutor(max_workers=workers) as ex:
            res = list(ex.map(check, [(own, p, lines[str(p)], rows.get(str(p), []), per[p], ink.get(str(p), []), extra.get(str(p), [])) for p in pages]))
        leaks = [x for r in res for x in r[1]]
        cuts = [x for r in res for x in r[2]]
        print(f"{st}: {sum(r[3] for r in res)} lines on {len(pages)} pages; {len(leaks)} bits of other lines' ink show "
              f"({sum(x['px'] for x in leaks)} pixels), {len(cuts)} bits of their own covered ({sum(x['px'] for x in cuts)} pixels)")
        for name, xs in (("shows", leaks), ("cut", cuts)):
            for x in sorted(xs, key=lambda x: -x["px"])[:show]:
                who = "marker" if x["owner"] == chp.MARKER else "header" if x["owner"] == chp.NOT_TEXT else f"word {x['owner']}"
                print(f"  {name}: page {x['page']} line {x['line']}, {x['px']} px of {who} (line {x['of']}) at {x['box']}")
        failed = failed or bool(leaks or cuts)
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
