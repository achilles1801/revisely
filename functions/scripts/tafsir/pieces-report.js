#!/usr/bin/env node
/**
 * Counts, over the whole copy of the tafsirs (604 page files, local), what Revo is given for a page: pieces that stop at
 * a colon ("he said:") or start after one beside other words, gaps that aren't marked, and how much of the page's ayat
 * the pieces reach (REVO-44, tafsir/whole.ts). It reads the documents as they are sent, not the code's idea of them.
 * No network, no cost. The copy isn't in the repository: tests check the same over generated text and page 379.
 *
 *   npm run build && node scripts/tafsir/pieces-report.js --pages <pages dir> [--question "What’s happening here?"]
 */
'use strict';
const fs = require('fs');
const path = require('path');
const lib = (m) => require(path.join(__dirname, '..', '..', 'lib', 'revo', 'tafsir', m));
const { asTafsirPage, ayahKey } = lib('pages');
const { selectPieces } = lib('select');
const { buildTafsirRequest } = lib('request');
const { TAFSIR_BOOKS } = lib('books');
const arg = (n, f) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : f);

const dir = arg('--pages');
const question = arg('--question', 'What’s happening here?');
const SPEAKER = /(قال|فقال|وقال|قالوا|يقول|قوله|روي|قيل|عن|حدثنا|said|says)[^.؟!]{0,80}:$/;
let bad = 0;
for (const book of TAFSIR_BOOKS) {
  const t = { pieces: 0, colon: 0, speaker: 0, starts: 0, gaps: 0, unmarked: 0, chars: 0, reached: 0, ayat: 0 };
  const pages = new Set();
  for (let page = 1; page <= 604; page++) {
    const file = asTafsirPage(JSON.parse(fs.readFileSync(path.join(dir, `p${page}.json`), 'utf8')), page);
    const { documents, request } = buildTafsirRequest({ question, place: 'x', books: selectPieces([file], { start: file.start, end: file.end }, question, true, [book]) });
    const texts = request.messages[0].content.filter((b) => b.type === 'document').map((b) => b.source.data);
    const passages = file.passages.filter((p) => p.book === book && ayahKey(p.to) >= file.start && ayahKey(p.from) < file.end);
    const sent = new Set(documents.filter((d) => d.book === book).flatMap((d) => d.segments.map((s) => s.passage)));
    t.ayat += passages.length;
    t.reached += passages.filter((p) => sent.has(p)).length;
    documents.forEach((d, i) =>
      d.segments.forEach((s, k) => {
        const { text } = s.passage;
        const goesOn = (a, b) => b && a.passage === b.passage && a.offset + a.length <= b.offset && /^[\s*]*$/.test(text.slice(a.offset + a.length, b.offset));
        const [prev, next] = [d.segments[k - 1], d.segments[k + 1]];
        const plain = s.plain.text.trim();
        t.pieces++;
        t.chars += s.plain.text.length;
        if (next && !goesOn(s, next)) {
          t.gaps++;
          if (!texts[i].slice(s.end, next.start).includes('[…]')) t.unmarked++;
          if (/:[\s*=–—-]*$/.test(plain)) t.colon++;
          if (SPEAKER.test(plain.replace(/[\s=–—-]+$/, ''))) {
            t.speaker++;
            pages.add(page);
          }
        }
        if (!(prev && goesOn(prev, s)) && /:[\s*=–—-]*$/.test(text.slice(0, s.offset))) t.starts++;
      }),
    );
  }
  bad += t.colon + t.starts + t.unmarked;
  console.log(
    `${book}: ${t.pieces} pieces; stop at a colon, other words follow ${t.colon} (after a speaker ${t.speaker}, on ${pages.size} pages); start after a colon ${t.starts}; gaps ${t.gaps}, not marked ${t.unmarked}; ` +
      `passages reached ${t.reached} of ${t.ayat}; ~${Math.round(t.chars / 604)} characters a page`,
  );
}
process.exit(bad ? 1 : 0);
