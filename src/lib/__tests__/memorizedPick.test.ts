import { ayahKey, ayahsBetween, ayahsOnPage, firstAyahOfPage, lastAyahOfPage } from '../ayahKeys';
import { plainText } from '../passages';
import {
  chosenAyahs,
  clearInSet,
  clearPage,
  firstOpenIn,
  leftOffAyah,
  onePart,
  pageOfSurah,
  pageWord,
  pagesOfAyahs,
  pickName,
  placeName,
  reachAyah,
  reachInSet,
  startAtAyah,
  startInSet,
  stopsPartway,
  wholePage,
  wholePageInSet,
} from '../memorizedPick';

const none = new Set<number>();
const P = 379; // An-Naml's 3rd page
const on = ayahsOnPage(P);

describe('the Memorized picker’s choice (MEM-8)', () => {
  it('[MEM-8] a tap fills from the first ayah to go on the page, and another moves the end', () => {
    const memorized = new Set(on.slice(0, 3));
    const first = reachAyah(null, on[6], P, memorized);
    expect(first).toEqual({ from: on[3], to: on[6] });
    expect(reachAyah(first, on[4], P, memorized)).toEqual({ from: on[3], to: on[4] });
  });

  it('[MEM-8] a tap on an ayah already memorized changes nothing, and it is never added again', () => {
    const memorized = new Set([on[1]]);
    const pick = { from: on[0], to: on[3] };
    expect(reachAyah(pick, on[1], P, memorized)).toBe(pick);
    expect(chosenAyahs(pick, memorized)).toEqual([on[0], on[2], on[3]]);
  });

  it('[MEM-8] a hold starts there; a tap is always where it ends, also before the start', () => {
    const held = startAtAyah(null, on[4], none);
    expect(held).toEqual({ from: on[4], to: on[4] });
    expect(reachAyah(held, on[6], P, none)).toEqual({ from: on[4], to: on[6] });
    expect(reachAyah({ from: on[4], to: on[6] }, on[2], P, none)).toEqual({ from: on[0], to: on[2] });
  });

  it('[MEM-8] a first tap fills from where they left off when that is on the page', () => {
    expect(reachAyah(null, on[6], P, none, on[3])).toEqual({ from: on[3], to: on[6] });
    expect(reachAyah(null, on[2], P, none, on[3])).toEqual({ from: on[0], to: on[2] });
  });

  it('[MEM-8] Whole page takes in the page; Clear takes only that page out', () => {
    const run = wholePage(wholePage(null, P, none), P + 1, none)!;
    expect(run).toEqual({ from: firstAyahOfPage(P), to: lastAyahOfPage(P + 1) });
    expect(clearPage(run, P + 1)).toEqual({ from: firstAyahOfPage(P), to: lastAyahOfPage(P) });
    expect(clearPage(run, P)).toEqual({ from: firstAyahOfPage(P + 1), to: lastAyahOfPage(P + 1) });
    expect(clearPage({ from: on[0], to: on[2] }, P)).toBeNull();
  });

  it('[MEM-8] opens after the latest Memorized entry, not at the first gap in the Quran', () => {
    const entries = [
      { pageNumber: 1, status: 'memorized' as const, dateMemorized: '2026-01-01T12:00:00.000Z' },
      { pageNumber: P, status: 'in_progress' as const, verses: on.slice(0, 3), dateMemorized: '2026-11-01T12:00:00.000Z' },
    ];
    const memorized = new Set([...ayahsOnPage(1), ...on.slice(0, 3)]);
    expect(leftOffAyah(entries, memorized)).toBe(on[3]);
  });

  describe('[MEM-8] [MEM-14] the latest is the entry, not the page dated last', () => {
    const Q = 301;
    const q = ayahsOnPage(Q);
    const part = (pageNumber: number, n: number, dateMemorized: string | null) => ({ pageNumber, status: 'in_progress' as const, verses: ayahsOnPage(pageNumber).slice(0, n), dateMemorized });
    const set = (pages: { pageNumber: number; verses: number[] }[]) => new Set(pages.flatMap((p) => p.verses));
    const known = (items: { day: string; pages: number[]; verses?: number[] }[]) => ({ items, dayOf: (iso: string) => iso.slice(0, 10) });
    const left = (pages: ReturnType<typeof part>[], items: { day: string; pages: number[]; verses?: number[] }[]) => leftOffAyah(pages, set(pages), known(items));

    it('going on with a page begun before another one', () => {
      const pages = [part(Q, 5, '2026-11-22T12:00:00.000Z'), part(P, 3, '2026-11-25T12:00:00.000Z')];
      const items = [
        { day: '2026-11-22', pages: [Q], verses: q.slice(0, 3) },
        { day: '2026-11-25', pages: [P], verses: on.slice(0, 3) },
        { day: '2026-11-28', pages: [Q], verses: q.slice(3, 5) },
      ];
      expect(left(pages, items)).toBe(q[5]);
      expect(left(pages, items.slice(0, 2))).toBe(on[3]);
      // Nothing known of the entries: the page dated last, as before.
      expect(leftOffAyah(pages, set(pages))).toBe(on[3]);
      expect(left(pages, [])).toBe(on[3]);
    });
    it('pages in part with no date of their own (the test scenarios’)', () => {
      const pages = [part(Q, 3, null), part(P, 5, null)];
      expect(left(pages, [{ day: '2026-11-22', pages: [Q], verses: q.slice(0, 3) }, { day: '2026-11-25', pages: [P], verses: on.slice(0, 5) }])).toBe(on[5]);
    });
    it('pages marked after it with no entry are later, and the same day they are not', () => {
      const pages = [part(Q, 3, '2026-11-22T12:00:00.000Z'), part(P, 3, '2026-11-25T12:00:00.000Z')];
      const entry = { pages: [Q], verses: q.slice(0, 3) };
      expect(left(pages, [{ day: '2026-11-22', ...entry }])).toBe(on[3]);
      expect(left(pages, [{ day: '2026-11-25', ...entry }])).toBe(q[3]);
    });
    it('of an entry’s pages, the one dated last, then the last in the Quran; what isn’t memorized any more is no entry', () => {
      const late = [part(Q, 3, '2026-11-25T12:00:00.000Z'), part(P, 3, '2026-11-25T13:00:00.000Z')];
      const both = { day: '2026-11-25', pages: [P, Q], verses: [...on.slice(0, 3), ...q.slice(0, 3)] };
      expect(left(late, [both])).toBe(on[3]);
      expect(left([part(Q, 3, null), part(P, 3, null)], [both])).toBe(Math.max(on[3], q[3]));
      expect(left(late, [both, { day: '2026-11-28', pages: [600] }])).toBe(on[3]);
    });
  });

  it('[MEM-8] with no dated entry, or nothing after the latest, it is the first ayah to go', () => {
    const memorized = new Set(ayahsOnPage(1));
    expect(leftOffAyah([{ pageNumber: 1, status: 'memorized', dateMemorized: null }], memorized)).toBe(firstAyahOfPage(2));
    const last = new Set(ayahsOnPage(604));
    expect(leftOffAyah([{ pageNumber: 604, status: 'memorized', dateMemorized: '2026-11-01T12:00:00.000Z' }], last)).toBe(1001);
  });

  it('[MEM-8] keeps to a sitting’s pages, across a gap', () => {
    const run = { from: firstAyahOfPage(P), to: lastAyahOfPage(P + 2) };
    expect(pagesOfAyahs(chosenAyahs(run, none, [P, P + 2]))).toEqual([P, P + 2]);
    expect(firstOpenIn([P, P + 2], new Set(ayahsOnPage(P)))).toBe(firstAyahOfPage(P + 2));
  });

  it('[MEM-8] names by surah and page, never by ayah number', () => {
    expect(plainText(placeName(P))).toBe('An-Naml, 3rd page');
    expect(plainText(pageOfSurah(P))).toBe('3rd page of 9');
    const three = chosenAyahs({ from: firstAyahOfPage(P), to: lastAyahOfPage(P + 2) }, none);
    expect(pagesOfAyahs(three)).toEqual([P, P + 1, P + 2]);
    expect(plainText(pickName(three))).toBe('An-Naml, 3rd to 5th page');
    expect(plainText(pickName(chosenAyahs({ from: firstAyahOfPage(377), to: lastAyahOfPage(378) }, none)))).toBe('An-Naml, first 2 pages');
    expect(plainText(pickName([ayahKey(67, 1), ayahKey(68, 1)]))).toBe('Al-Mulk to Al-Qalam');
    expect(pageWord(385)).toBe('last page');
    // Partway down a surah's last page is not the whole surah.
    expect(plainText(pickName(ayahsBetween(ayahKey(67, 1), ayahKey(67, 29))))).toBe('Al-Mulk, first 3 pages');
    expect(plainText(pickName(ayahsBetween(ayahKey(67, 1), ayahKey(67, 30))))).toBe('Al-Mulk');
  });

  it('[MEM-8] says when the run stops partway down its last page', () => {
    expect(stopsPartway([on[0], on[1]])).toBe(true);
    expect(stopsPartway(on)).toBe(false);
  });
});

describe('an entry being edited (MEM-15): several parts', () => {
  const next = ayahsOnPage(P + 1);
  const sorted = (s: ReadonlySet<number>) => [...s].sort((a, b) => a - b);

  it('[MEM-15] a tap on one of its ayahs is where that part stops; the parts after it stay', () => {
    const entry = new Set([...on.slice(0, 5), ...next.slice(2, 4)]);
    expect(sorted(reachInSet(entry, on[2], P, none))).toEqual([...on.slice(0, 3), ...next.slice(2, 4)]);
    // Its last ayah: nothing after it to take off.
    expect(sorted(reachInSet(entry, on[4], P, none))).toEqual(sorted(entry));
  });

  it('[MEM-15] a tap past a part fills to it, on the same page and on the next', () => {
    const entry = new Set(on.slice(0, 2));
    expect(sorted(reachInSet(entry, on[4], P, none))).toEqual(on.slice(0, 5));
    expect(sorted(reachInSet(entry, next[1], P + 1, none))).toEqual([...on, ...next.slice(0, 2)]);
  });

  it('[MEM-15] a tap in another surah, pages on, starts a part at that page’s first ayah to go: nothing between is taken', () => {
    const entry = new Set([1001, 1002]);
    expect(sorted(reachInSet(entry, on[2], P, new Set([on[0]])))).toEqual([1001, 1002, on[1], on[2]]);
  });

  it('[MEM-15] a tap before every part adds one; the rest stay', () => {
    const entry = new Set(next);
    expect(sorted(reachInSet(entry, on[1], P, none))).toEqual([on[0], on[1], ...next]);
  });

  it('[MEM-15] a hold is where a part starts; elsewhere it starts one', () => {
    const entry = new Set(on.slice(0, 5));
    expect(sorted(startInSet(entry, on[3], none))).toEqual([on[3], on[4]]);
    expect(sorted(startInSet(entry, next[0], none))).toEqual([...on.slice(0, 5), next[0]]);
  });

  it('[MEM-15] what is memorized outside the entry is never taken, and doesn’t break a part', () => {
    const outside = new Set([on[2]]);
    const entry = new Set([on[0], on[1], on[3], on[4]]);
    expect(reachInSet(entry, on[2], P, outside)).toBe(entry);
    expect(startInSet(entry, on[2], outside)).toBe(entry);
    expect(sorted(reachInSet(entry, on[1], P, outside))).toEqual([on[0], on[1]]);
    expect(sorted(startInSet(entry, on[3], outside))).toEqual([on[3], on[4]]);
    expect(sorted(wholePageInSet(new Set(), P, outside))).toEqual(on.filter((k) => k !== on[2]));
    expect(onePart(sorted(entry), outside)).toBe(true);
    expect(onePart(sorted(entry), none)).toBe(false);
  });

  it('[MEM-15] Whole page and Clear are that page’s alone', () => {
    const entry = new Set([...on.slice(0, 2), ...next]);
    expect(sorted(wholePageInSet(entry, P, none))).toEqual([...on, ...next]);
    expect(sorted(clearInSet(entry, P))).toEqual(next);
  });
});
