#!/usr/bin/env python3
"""Compare every word of the app's Qur'an text (src/data/quranWords.dat) with a second text: Tanzil's Uthmani.

  python3 scripts/check-quran-words.py TANZIL.xml          # the differences, as code points; exits 1 if any
  python3 scripts/check-quran-words.py TANZIL.xml --write  # puts in CORRECTIONS and remakes the prints

TANZIL.xml is Tanzil's "quran-uthmani", without pause marks, sajda and hizb signs (version 1.1). A copy comes with the
quran_transcript package (quran-script/quran-uthmani-without-pause-sajda-hizb-marks.xml). It isn't kept in this
repository: what the tests need of it is a fingerprint of each ayah (tests/scenarios/fixtures/quranText/
tanzilUthmani.json), and nothing of the text itself (WORD-1).

Run it with --write after rebuilding quranWords.dat (scripts/build-quran-words.py on feature/mistake-detection): the word
text it starts from, quran.com's, has three words the printed page spells another way (Majd, Nov 30 2026: "Correct three
misspelled words: Build it"). Then run scripts/build-page-first-words.js.

The same text written with other code points (a shadda before or after its vowel, an alef with its madda as one character or
two) is the same here: both sides are put in Unicode's normal form C first. What else may differ is below, named.
"""
import hashlib
import json
import sys
import unicodedata
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORDS = ROOT / "src" / "data" / "quranWords.dat"
PRINTS = ROOT / "tests" / "scenarios" / "fixtures" / "quranText" / "tanzilUthmani.json"

# What the printed page has, word by word, in code points: (surah, ayah, word from 1): (quran.com's, the page's).
CORRECTIONS = {
    (5, 52, 12): ("062F 064E 0627 0653 0626 0650 0631 064E 00A0 0629 064C 06ED", "062F 064E 0627 0653 0626 0650 0631 064E 0629 064C 06ED"),
    (11, 13, 3): ("0627 0641 0652 062A 064E 0631 064E 0627 0647 064F", "0671 0641 0652 062A 064E 0631 064E 0649 0670 0647 064F"),
    (80, 25, 1): ("0627 064E 0646 0651 064E 0627", "0623 064E 0646 0651 064E 0627"),
}
# The five words that may differ from Tanzil's, and nothing else: two words of the text that the mushaf's glyphs draw as one
# (the app keeps them as one, with a no-break space inside), and Hafs's short pause without breath, which the app writes on
# its word in 18:1 (Tanzil's copy is without pause marks). Where each is, its code points, and what Tanzil writes there.
PINNED = {
    (2, 181): (3, "0628 064E 0639 0652 062F 064E 00A0 0645 064E 0627", "0628 064E 0639 0652 062F 064E 0020 0645 064E 0627"),
    (8, 6): (4, "0628 064E 0639 0652 062F 064E 00A0 0645 064E 0627", "0628 064E 0639 0652 062F 064E 0020 0645 064E 0627"),
    (13, 37): (8, "0628 064E 0639 0652 062F 064E 00A0 0645 064E 0627", "0628 064E 0639 0652 062F 064E 0020 0645 064E 0627"),
    (18, 1): (11, "0639 0650 0648 064E 062C 064E 0627 06DC", "0639 0650 0648 064E 062C 064E 0627"),
    (37, 130): (3, "0625 0650 0644 0652 00A0 064A 064E 0627 0633 0650 064A 0646 064E", "0625 0650 0644 0652 0020 064A 064E 0627 0633 0650 064A 0646 064E"),
}
# How many words each ayah has, joined and hashed: every word number in the app, and in the checker that is running, counts on
# them, so a spelling never changes them.
COUNTS = "4bae933eae00a30050a29304a29732e3f328f5683b3b2bd082f3710a4cf57a13"


def text(points):
    return "".join(chr(int(p, 16)) for p in points.split())


def points(word):
    return " ".join(f"{ord(c):04X}" for c in word)


def comparable(ayah, ref):
    """The app's ayah as Tanzil would write it, its pinned word alone put in Tanzil's way; None when it isn't there as pinned."""
    if ref in PINNED:
        at, ours, theirs = PINNED[ref]
        words = ayah.split(" ")
        if len(words) < at or words[at - 1] != text(ours):
            return None
        words[at - 1] = text(theirs)
        ayah = " ".join(words)
    return unicodedata.normalize("NFC", ayah)


def print_of(ayah):
    return hashlib.sha256(unicodedata.normalize("NFC", ayah).encode()).hexdigest()[:16]


def main():
    write = "--write" in sys.argv
    files = [a for a in sys.argv[1:] if not a.startswith("--")]
    if len(files) != 1:
        sys.exit(__doc__)
    raw = WORDS.read_text(encoding="utf8")
    data = json.loads(raw)
    tanzil = [((int(s.get("index")), int(a.get("index"))), a.get("text")) for s in ET.parse(files[0]).getroot().findall("sura") for a in s.findall("aya")]
    if not (len(tanzil) == len(data["uthmani"]) == len(data["counts"]) == 6236):
        sys.exit("not the same 6,236 ayat")
    if hashlib.sha256(",".join(map(str, data["counts"])).encode()).hexdigest() != COUNTS:
        sys.exit("an ayah has more or fewer words than before: every word number after it would move")

    if write:
        for v, (ref, _) in enumerate(tanzil):
            words = data["uthmani"][v].split(" ")
            for (s, a, i), (was, now) in CORRECTIONS.items():
                if (s, a) != ref:
                    continue
                if words[i - 1] not in (text(was), text(now)):
                    sys.exit(f"{s}:{a}:{i} is neither quran.com's word nor the page's: {points(words[i - 1])}")
                words[i - 1] = text(now)
            data["uthmani"][v] = " ".join(words)
        WORDS.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf8")
        PRINTS.parent.mkdir(parents=True, exist_ok=True)
        lines = ",\n  ".join(json.dumps([p for p in (print_of(t) for (s, _), t in tanzil if s == sura)]) for sura in range(1, 115))
        source = "Tanzil's Uthmani text 1.1, without pause marks, sajda and hizb signs: the first 16 digits of each ayah's SHA-256 in normal form C, a row per surah. Made by scripts/check-quran-words.py; tanzil.net"
        PRINTS.write_text('{\n "source": ' + json.dumps(source) + ',\n "ayat": [\n  ' + lines + "\n ]\n}\n", encoding="utf8")

    wrong = 0
    same = 0
    for v, (ref, theirs) in enumerate(tanzil):
        ours = data["uthmani"][v]
        if len(ours.split(" ")) != data["counts"][v]:
            sys.exit(f"{ref}: the words don't add up")
        mine = comparable(ours, ref)
        other = unicodedata.normalize("NFC", theirs)
        if mine is None:
            wrong += 1
            print(f"{ref[0]}:{ref[1]} word {PINNED[ref][0]} isn't as it is pinned [{PINNED[ref][1]}]: {ours}")
            continue
        if mine == other:
            same += data["counts"][v]
            continue
        a, b = mine.split(" "), other.split(" ")
        for i in range(max(len(a), len(b))):
            x, y = (a[i] if i < len(a) else ""), (b[i] if i < len(b) else "")
            if x != y:
                wrong += 1
                print(f"{ref[0]}:{ref[1]} word {i + 1}  app {x} [{points(x)}]  Tanzil {y} [{points(y)}]")
            else:
                same += 1
    print(f"{same:,} of {sum(data['counts']):,} words the same; {wrong} differ")
    sys.exit(1 if wrong else 0)


if __name__ == "__main__":
    main()
