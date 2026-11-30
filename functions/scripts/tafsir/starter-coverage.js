#!/usr/bin/env node
/**
 * What each of the app's own questions sends of all 604 pages, against "What's happening here?" (REVO-44): for each book alone
 * and all four, the share of the page's ayat whose passages are sent, and the pages where anything differs. No API, no key.
 *
 * Nov 30 2026, before they stopped searching: "What do these ayat teach?" sent 68% of the ayat of Ibn Kathir, al-Tabari and
 * al-Qurtubi (99 to 100% for the other two starters), under half of them on about 165 pages each.
 *
 *   npm run build && node scripts/tafsir/starter-coverage.js <the book files: out/v1 of build-tafsir.js> [--ayat]
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { selectPieces, passagesFor } = require('../../lib/revo/tafsir/select');
const { asTafsirPage, ayahKey } = require('../../lib/revo/tafsir/pages');

const dir = process.argv[2];
if (!dir) throw new Error('where are the book files? (build-tafsir.js writes them to out/v1)');
const FIRST = 'What’s happening here?';
const OWN = [FIRST, 'What do these ayat teach?', 'Who is this about?', 'What does this ayah mean?', 'What does it teach?', 'What happened here?', 'What does the tafsir say?', 'ماذا تعلمنا هذه الآيات؟'];
const BOOKS = [['ibnKathir'], ['tabari'], ['qurtubi'], ['saadi'], ['tabari', 'ibnKathir', 'qurtubi', 'saadi']];
const key = (pieces) => JSON.stringify(pieces.map((b) => [b.book, b.pieces.map((x) => [ayahKey(x.passage.from), x.range])]));
const pages = Array.from({ length: 604 }, (_, i) => asTafsirPage(JSON.parse(fs.readFileSync(path.join(dir, `p${i + 1}.json`), 'utf8')), i + 1));
let differ = 0;
const ayatOf = (passage, page) => {
  const from = Math.max(ayahKey(passage.from), page.start);
  const to = Math.min(ayahKey(passage.to), page.end - 1);
  return to < from ? 0 : Math.floor(from / 1000) === Math.floor(to / 1000) ? to - from + 1 : 1;
};
for (const books of BOOKS) {
  for (const q of OWN) {
    let all = 0;
    let sent = 0;
    let pagesOff = 0;
    for (const page of pages) {
      const scope = { start: page.start, end: page.end };
      const got = selectPieces([page], scope, q, true, books);
      if (key(got) !== key(selectPieces([page], scope, FIRST, true, books))) pagesOff++;
      const has = new Set(got.flatMap((b) => b.pieces.map((x) => `${b.book}:${ayahKey(x.passage.from)}`)));
      for (const x of passagesFor([page], scope)) {
        if (!books.includes(x.book)) continue;
        all += ayatOf(x, page);
        if (has.has(`${x.book}:${ayahKey(x.from)}`)) sent += ayatOf(x, page);
      }
    }
    differ += pagesOff;
    console.log(`${books.join('+').padEnd(34)} ${((100 * sent) / all).toFixed(1).padStart(5)}%  ${String(pagesOff).padStart(3)} pages differ  ${q}`);
  }
}
if (process.argv.includes('--ayat')) {
  for (const q of OWN.slice(1)) {
    const seen = new Set();
    let off = 0;
    for (const page of pages) {
      for (let a = page.start; a < page.end; a++) {
        if (a % 1000 === 0 || seen.has(a) || !page.passages.some((x) => ayahKey(x.from) <= a && ayahKey(x.to) >= a)) continue;
        seen.add(a);
        const scope = { start: a, end: a + 1 };
        if (key(selectPieces([page], scope, q, true)) !== key(selectPieces([page], scope, FIRST, true))) off++;
      }
    }
    differ += off;
    console.log(`a held ayah: ${off} of ${seen.size} differ  ${q}`);
  }
}
console.log(differ === 0 ? 'every one sends what the first does' : `${differ} differ`);
process.exit(differ === 0 ? 0 : 1);
