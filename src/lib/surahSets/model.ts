// Your surahs, as the rules see it (SEAL-2, SEAL-3, SEAL-5). Pure: what is memorized (the pages, MEM-1), his picks and the days his
// ayahs were first marked go in; cards, sets, seals and badges come out. Lengths are in pages, each ayah counting for its share of its
// page (MEM-2), so a set's "3 pages left" is the same measure as everything else in the app.
//
//   a card    one of his picks; done when every ayah of its surah is memorized
//   a set     his picks that begin in one juz (Al-Furqan begins in 18); done when every card in it is
//   a seal    a whole juz memorized, picked or not; it goes again when an ayah of it is un-marked
//   the Qur'an seal: all 30

import { ayahCount, ayahSharesOnPage, suraOf, type AyahKey } from '../ayahKeys';
import { ayahsOfItem, memorizedAyahs, type MemorizationItemLike, type PageMemorization } from '../memorizedAyahs';
import { getMushafEdition, type MushafEditionId } from '../mushafEdition';
import { allAyahs, juzAyahs, juzOfAyah, juzOfSurah } from './juz';

export interface SurahCard {
  surah: number;
  /** The juz its ayahs are in; the first is its set's. */
  juz: number[];
  ayahs: number;
  memorizedAyahs: number;
  /** Its length, and what of it is memorized, in pages. */
  pages: number;
  memorized: number;
  done: boolean;
  /** Something of it is memorized. */
  started: boolean;
  /** The order its first ayah was marked among his started picks (SEAL-3); null until started. */
  no: number | null;
}

/** A surah's ayahs inside one juz (Al-Kahf's last pages in 16). */
export interface JuzPart {
  surah: number;
  firstAyah: number;
  lastAyah: number;
  /** Every ayah of the surah is in this juz. */
  whole: boolean;
  pages: number;
  memorized: number;
}

export interface JuzState {
  juz: number;
  parts: JuzPart[];
  pages: number;
  memorized: number;
  /** Every ayah memorized (SEAL-2). */
  sealed: boolean;
  /** What it would be with every pick memorized. */
  withPicks: number;
  /** His picks would make it whole. */
  sealable: boolean;
}

export interface PickSet {
  juz: number;
  cards: SurahCard[];
  done: boolean;
  /** Pages of its cards not memorized yet. */
  left: number;
}

export const BADGES: readonly number[] = [1, 5, 10, 15, 20, 30];

export interface SurahSets {
  cards: SurahCard[];
  sets: PickSet[];
  juz: JuzState[];
  /** The juz sealed, in order. */
  sealed: number[];
  /** Every surah memorized whole, picked or not. */
  wholeSurahs: number[];
  /** All 30. */
  quran: boolean;
  /** Of the whole Qur'an, 0 to 1. */
  total: number;
  /** Badges, by seals: earned or not. */
  badges: { at: number; earned: boolean }[];
  /** The surah he is memorizing (SEAL-3; Majd, Dec 4 2026: "users can only memorize one surah at a time"): the one he chose, while
   * it is one of his picks and not memorized whole. None otherwise. */
  current: SurahCard | null;
  /** The juz he is memorizing in: the one holding the current surah's first ayah not memorized. Its seal glows (SEAL-4, SEAL-5). */
  currentJuz: number | null;
  /**
   * The juz his picks would seal soonest (SEAL-4; Majd, Dec 5 2026: "the closest to a full set thing should be based off what i currently
   * already have memorized ... which would make me closer to a seal"): of the juz what is memorized and his picks would make whole, the
   * one with the least left to memorize, and the picks still to memorize in it.
   */
  nextSeal: { juz: number; left: number; picks: number[] } | null;
  /** What Your surahs leads with (SEAL-4): the set holding the surah he is memorizing, else the juz closest to a seal, else the smallest set. */
  featured: PickSet | null;
}

interface Lengths {
  share: Map<AyahKey, number>;
  surah: Map<number, number>;
  juz: number[];
}
const lengths = new Map<MushafEditionId, Lengths>();
function lengthsFor(edition: MushafEditionId): Lengths {
  let l = lengths.get(edition);
  if (!l) {
    const share = new Map<AyahKey, number>();
    for (let p = 1; p <= 604; p++) for (const [k, v] of ayahSharesOnPage(p, edition)) share.set(k, v);
    const surah = new Map<number, number>();
    const juz = Array.from({ length: 30 }, () => 0);
    for (const k of allAyahs()) {
      const v = share.get(k) ?? 0;
      surah.set(suraOf(k), (surah.get(suraOf(k)) ?? 0) + v);
      juz[juzOfAyah(k) - 1] += v;
    }
    l = { share, surah, juz };
    lengths.set(edition, l);
  }
  return l;
}

/** The first day an ayah of each surah was marked, from the account's memorization items (SEAL-3). */
export function firstMarkedDays(items: readonly MemorizationItemLike[], edition: MushafEditionId = getMushafEdition()): Map<number, string> {
  const out = new Map<number, string>();
  for (const item of items) {
    for (const s of new Set(ayahsOfItem(item, edition).map(suraOf))) {
      const was = out.get(s);
      if (!was || item.day < was) out.set(s, item.day);
    }
  }
  return out;
}

export function surahSets(
  pages: readonly PageMemorization[],
  picks: readonly number[],
  firstMarked: ReadonlyMap<number, string> = new Map(),
  edition: MushafEditionId = getMushafEdition(),
  /** The surah he chose to memorize (`activeSurah`), if any. */
  active: number | null = null,
): SurahSets {
  const len = lengthsFor(edition);
  const mem = new Set(memorizedAyahs(pages, edition));
  const share = (k: AyahKey) => len.share.get(k) ?? 0;

  const juz: JuzState[] = Array.from({ length: 30 }, (_, i) => ({ juz: i + 1, parts: [], pages: len.juz[i], memorized: 0, sealed: false, withPicks: 0, sealable: false }));
  const picked = new Set(picks);
  for (let j = 1; j <= 30; j++) {
    const st = juz[j - 1];
    let whole = true;
    for (const k of juzAyahs(j)) {
      const v = share(k);
      const s = suraOf(k);
      let part = st.parts[st.parts.length - 1];
      if (!part || part.surah !== s) {
        part = { surah: s, firstAyah: k % 1000, lastAyah: k % 1000, whole: false, pages: 0, memorized: 0 };
        st.parts.push(part);
      }
      part.lastAyah = k % 1000;
      part.pages += v;
      if (mem.has(k)) part.memorized += v;
      if (mem.has(k)) st.memorized += v;
      else whole = false;
      if (mem.has(k) || picked.has(suraOf(k))) st.withPicks += v;
    }
    for (const part of st.parts) part.whole = part.firstAyah === 1 && part.lastAyah === ayahCount(part.surah);
    st.sealed = whole;
    st.sealable = !whole && st.withPicks >= st.pages - 1e-9;
  }

  // Started picks are numbered by the day their first ayah was marked; one memorized before any item (no day) comes first.
  const started = picks.filter((s) => {
    for (let a = 1; a <= ayahCount(s); a++) if (mem.has(s * 1000 + a)) return true;
    return false;
  });
  const order = [...started].sort((a, b) => (firstMarked.get(a) ?? '').localeCompare(firstMarked.get(b) ?? '') || a - b);
  const no = new Map(order.map((s, i) => [s, i + 1]));

  const cards: SurahCard[] = [...picks].sort((a, b) => a - b).map((s) => {
    let memorizedAyahsN = 0;
    let memorizedPages = 0;
    for (let a = 1; a <= ayahCount(s); a++) {
      const k = s * 1000 + a;
      if (mem.has(k)) { memorizedAyahsN++; memorizedPages += share(k); }
    }
    const ayahs = ayahCount(s);
    return {
      surah: s, juz: juzOfSurah(s), ayahs, memorizedAyahs: memorizedAyahsN, pages: len.surah.get(s) ?? 0, memorized: memorizedPages,
      done: memorizedAyahsN === ayahs, started: memorizedAyahsN > 0, no: no.get(s) ?? null,
    };
  });

  const bySet = new Map<number, SurahCard[]>();
  for (const c of cards) bySet.set(c.juz[0], [...(bySet.get(c.juz[0]) ?? []), c]);
  const sets: PickSet[] = [...bySet].sort(([a], [b]) => a - b).map(([j, cs]) => ({
    juz: j, cards: cs, done: cs.every((c) => c.done), left: cs.reduce((n, c) => n + c.pages - c.memorized, 0),
  }));

  const sealed = juz.filter((j) => j.sealed).map((j) => j.juz);
  const wholeSurahs: number[] = [];
  for (let s = 1; s <= 114; s++) {
    let all = true;
    for (let a = 1; a <= ayahCount(s) && all; a++) if (!mem.has(s * 1000 + a)) all = false;
    if (all) wholeSurahs.push(s);
  }
  const current = (active != null && cards.find((c) => c.surah === active && !c.done)) || null;
  let currentJuz: number | null = null;
  if (current) for (let a = 1; a <= current.ayahs && currentJuz == null; a++) if (!mem.has(current.surah * 1000 + a)) currentJuz = juzOfAyah(current.surah * 1000 + a);
  const open = sets.filter((s) => !s.done);
  const sealable = open.filter((s) => juz[s.juz - 1].sealable).sort((a, b) => a.left - b.left || a.juz - b.juz);
  const featured = (current && sets.find((s) => s.cards.includes(current))) || sealable[0] || [...open].sort((a, b) => a.left - b.left || a.juz - b.juz)[0] || null;
  const total = juz.reduce((n, j) => n + j.memorized, 0) / juz.reduce((n, j) => n + j.pages, 0);
  const seal = juz.filter((j) => j.sealable).sort((a, b) => a.pages - a.memorized - (b.pages - b.memorized) || a.juz - b.juz)[0];
  const nextSeal = seal
    ? { juz: seal.juz, left: seal.pages - seal.memorized, picks: [...new Set(seal.parts.filter((p) => picked.has(p.surah) && p.memorized < p.pages - 1e-9).map((p) => p.surah))] }
    : null;
  return {
    cards, sets, juz, sealed, wholeSurahs, quran: sealed.length === 30, total,
    badges: BADGES.map((at) => ({ at, earned: sealed.length >= at })), current, currentJuz, nextSeal, featured,
  };
}

/** How much of a surah is memorized, in pages by each ayah's share (MEM-2). */
export function surahMemorizedPages(surah: number, memorized: ReadonlySet<AyahKey>, edition: MushafEditionId = getMushafEdition()): number {
  const share = lengthsFor(edition).share;
  let n = 0;
  for (let a = 1; a <= ayahCount(surah); a++) if (memorized.has(surah * 1000 + a)) n += share.get(surah * 1000 + a) ?? 0;
  return n;
}

/** A surah's length in pages (MEM-2). */
export function surahLength(surah: number, edition: MushafEditionId = getMushafEdition()): number {
  return lengthsFor(edition).surah.get(surah) ?? 0;
}

/** Seals sealed now that haven't been shown sealed before (SEAL-6): each juz's moment comes once, ever. */
export function newSeals(sealed: readonly number[], seen: readonly number[]): number[] {
  const was = new Set(seen);
  return sealed.filter((j) => !was.has(j));
}
