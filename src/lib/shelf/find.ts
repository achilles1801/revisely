// The magnifier of Coverage and Pace (ACT-61; Majd, Dec 1 2026: "how to quickly go to a specific juz or surah"): the juz and surahs
// there is something to say of, by name or number. Pure.

import { getAllSurahs } from '../quranData';
import { foldName } from '../revisedPicker';
import { surahName } from '../passages';

export interface Place {
  of: 'juz' | 'surah';
  number: number;
}

const JUZ_WORD = /^(juz|jz|para|parah|الجزء|جزء)?$/;
const SURAH_WORD = /^(surah|sura|surat|سوره)?$/;

/**
 * What a search finds, of `places`: a juz by its number ("30", "juz 30", «الجزء ٣٠»), a surah by its name or number, those whose name
 * begins with it first. Nothing typed, all of them.
 */
export function findPlaces<P extends Place>(query: string, places: readonly P[]): P[] {
  const q = foldName(query);
  if (q === '') return [...places];
  const digits = q.replace(/[^0-9]/g, '');
  const word = q.replace(/[0-9]/g, '');
  if (digits !== '') {
    const n = Number(digits);
    return places.filter((p) => p.number === n && (p.of === 'juz' ? JUZ_WORD : SURAH_WORD).test(word));
  }
  const names = new Map(getAllSurahs().map((s) => [s.number, [surahName(s.number), s.name, s.nameArabic].map(foldName)]));
  // "An-Naml" is found by "naml" as by "an": its article isn't what is typed.
  const bare = (n: string) => n.replace(/^(al|an|ar|as|ash|at|az|ad|adh|ال)/, '');
  const how = (p: P): number => {
    const own = p.of === 'surah' ? (names.get(p.number) ?? []) : [];
    if (own.some((n) => n.startsWith(q) || bare(n).startsWith(q))) return 0;
    return own.some((n) => n.includes(q)) ? 1 : 2;
  };
  const found = places.map((p) => ({ p, at: how(p) })).filter((x) => x.at < 2);
  return found.sort((a, b) => a.at - b.at || a.p.number - b.p.number).map((x) => x.p);
}
