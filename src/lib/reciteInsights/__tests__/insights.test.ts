import type { Mark } from '../../reciteLive/contract';
import type { ClearRecord, MemoryRecord, TakeRecord } from '../../reciteMemory/record';
import {
  countMarks,
  meanScore,
  mistakeKindOf,
  passageRecitation,
  perPage,
  recitationInsights,
  similarSlips,
  slippingPassages,
  takeMistakes,
  WINDOW_DAYS,
  weekScores,
} from '../insights';
import { wordMemories } from '../../reciteMemory/memory';
import { quranWords } from '../../recite/__fixtures__/quranWords';
import { pagesReached, PER_PAGE_FROM, takePages } from '../../reciteLive/score';

// Words of Al-Kahf 22–23 and Al-Baqarah 48 (the app's word numbers are only identities here).
const KAHF22 = 21000;
const KAHF23 = 21040;
const BAQ48 = 500;
const TODAY = '2026-11-16';

const day = (offset: number) => {
  const d = new Date(Date.UTC(2026, 10, 16 + offset));
  return d.toISOString().slice(0, 10);
};

const mark = (w: number, ayah: [number, number], kind: Mark['kind'], extra: Partial<Mark> = {}): Mark => ({
  id: `${w}:${kind}:${extra.detail ?? extra.rule ?? ''}`,
  w,
  ayah,
  kind,
  sure: 'clear',
  ...extra,
});

let n = 0;
function take(offset: number, marks: Mark[] = [], over: Partial<TakeRecord> = {}): TakeRecord {
  n += 1;
  const createdAt = Date.UTC(2026, 10, 16 + offset, 19) + n * 60_000;
  return {
    id: `t${n}`,
    kind: 'take',
    take: null,
    createdAt,
    rev: createdAt,
    day: day(offset),
    level: 'words',
    hidden: false,
    from: 20990,
    to: 21099,
    secs: 120,
    mistakes: marks.length,
    tajweed: 0,
    unclear: 0,
    accuracy: 0.98,
    marks,
    passed: [],
    recordingId: null,
    ...over,
  };
}

const clear = (offset: number, w: number, group: ClearRecord['group']): ClearRecord => {
  n += 1;
  const createdAt = Date.UTC(2026, 10, 16 + offset, 21) + n * 60_000;
  return { id: `c${n}`, kind: 'clear', createdAt, rev: createdAt, day: day(offset), w, group };
};

describe('Recite insights: what counts as a mistake', () => {
  it('counts words, skips, extras and sure slips; never Not clear or tajweed', () => {
    expect(mistakeKindOf(mark(1, [1, 1], 'word'))).toBe('wrong');
    expect(mistakeKindOf(mark(1, [1, 1], 'skipped'))).toBe('skipped');
    expect(mistakeKindOf(mark(1, [1, 1], 'added'))).toBe('added');
    expect(mistakeKindOf(mark(1, [1, 1], 'harakat'))).toBe('harakat');
    expect(mistakeKindOf(mark(1, [1, 1], 'letter'))).toBe('letter');
    // Not clear: a haraka or letter heard only past the normal bar.
    expect(mistakeKindOf(mark(1, [1, 1], 'harakat', { sure: 'likely' }))).toBeNull();
    expect(mistakeKindOf(mark(1, [1, 1], 'letter', { sure: 'likely' }))).toBeNull();
    expect(mistakeKindOf(mark(1, [1, 1], 'tajweed', { rule: 'ghunnah' }))).toBeNull();
    // A wrong word heard only "likely" is still a wrong word (the contract counts word marks at both bars).
    expect(mistakeKindOf(mark(1, [1, 1], 'word', { sure: 'likely' }))).toBe('wrong');
  });

  it('counts Not clear and tajweed apart, and tajweed only from Strict takes', () => {
    const words = take(0, [mark(KAHF22, [18, 22], 'word'), mark(KAHF22 + 1, [18, 22], 'harakat', { sure: 'likely' }), mark(KAHF22 + 2, [18, 22], 'tajweed')]);
    const strict = take(0, [mark(KAHF23, [18, 23], 'tajweed', { rule: 'madd_munfasil' })], { level: 'strict' });
    expect(countMarks([words, strict])).toEqual({
      kinds: { wrong: 1, skipped: 0, added: 0, harakat: 0, letter: 0 },
      mistakes: 1,
      unclear: 1,
      tajweed: 1,
    });
  });
});

describe('Recite insights: the score', () => {
  it('weights each take’s score by the words it recited, so it lies between the rows’ scores', () => {
    const short = take(0, [], { from: 1, to: 10, accuracy: 0.9 });
    const long = take(0, [], { from: 1, to: 90, accuracy: 1 });
    expect(meanScore([short, long])).toBeCloseTo(0.99, 5);
    expect(meanScore([])).toBeNull();
  });

  it('draws the last week ending today, oldest first', () => {
    const weeks = weekScores([take(0, [], { accuracy: 0.99 }), take(-7, [], { accuracy: 0.97 }), take(-60)], TODAY, 3);
    expect(weeks.map((w) => w.to)).toEqual([day(-14), day(-7), TODAY]);
    expect(weeks.map((w) => w.takes)).toEqual([0, 1, 1]);
    expect(weeks[0].score).toBeNull();
    expect(weeks[2].score).toBeCloseTo(0.99, 5);
  });
});

describe('Recite insights: passages that keep slipping', () => {
  it('gathers words still marked into runs of neighbouring ayat, the most slipped first', () => {
    const records: MemoryRecord[] = [
      take(-6, [mark(KAHF22, [18, 22], 'word'), mark(KAHF23, [18, 23], 'harakat')]),
      take(-4, [mark(KAHF22, [18, 22], 'word')]),
      // Al-Kahf 23's slip again (right on -4 alone isn't enough to clear it).
      take(-2, [mark(KAHF22 + 5, [18, 22], 'skipped'), mark(KAHF23, [18, 23], 'harakat')]),
      take(-1, [mark(BAQ48, [2, 48], 'word')], { from: 400, to: 600 }),
    ];
    const slipping = slippingPassages(wordMemories(records));
    expect(slipping).toHaveLength(2);
    expect(slipping[0]).toMatchObject({ sura: 18, from: 22, to: 23, wordMistakes: 2, wrong: 3, tries: 3 });
    expect(slipping[0].words.map((w) => w.w)).toEqual([KAHF22, KAHF22 + 5, KAHF23]);
    expect(slipping[0].words.map((w) => w.group)).toEqual(['word', 'word', 'slip']);
    expect(slipping[1]).toMatchObject({ sura: 2, from: 48, to: 48, wrong: 1, tries: 1, lastDay: day(-1) });
  });

  it('leaves out words cleared, Not clear and tajweed notes', () => {
    const records: MemoryRecord[] = [
      take(-5, [mark(KAHF22, [18, 22], 'word'), mark(KAHF23, [18, 23], 'harakat', { sure: 'likely' }), mark(KAHF23 + 1, [18, 23], 'tajweed')], { level: 'strict' }),
      // Right on two different days: cleared.
      take(-3, [], { level: 'strict' }),
      take(-2, [mark(KAHF23 + 1, [18, 23], 'tajweed')], { level: 'strict' }),
    ];
    expect(slippingPassages(wordMemories(records))).toEqual([]);
    const ins = recitationInsights(records, TODAY);
    expect(ins.stillMarked).toBe(0);
    expect(ins.stillMarkedTajweed).toBe(1);
  });

  it('a passage was last recited by the latest take over its words, one that heard them only as Not clear too', () => {
    const records: MemoryRecord[] = [
      take(-5, [mark(KAHF23, [18, 23], 'harakat')]),
      // Heard only as Not clear: not said clearly, so a wrong try (RMEM-2, Majd's Nov 20 (a)).
      take(-1, [mark(KAHF23, [18, 23], 'harakat', { sure: 'likely' })]),
    ];
    const [p] = recitationInsights(records, TODAY).slipping;
    expect(p).toMatchObject({ sura: 18, from: 23, wrong: 2, tries: 2, lastDay: day(-1) });
  });

  it('keeps passages in different surahs apart, even when their ayah numbers touch', () => {
    const records: MemoryRecord[] = [take(-1, [mark(100, [1, 7], 'word'), mark(101, [2, 1], 'word')], { from: 90, to: 110 })];
    expect(slippingPassages(wordMemories(records)).map((p) => [p.sura, p.from])).toEqual([
      [1, 7],
      [2, 1],
    ]);
  });
});

describe('Recite insights: similar ayahs', () => {
  it('groups slips into a similar ayah by where they went, and endings apart', () => {
    const into = (ayah: [number, number], extra = {}) => ({ w: 1900, ayah, ...extra });
    const takes = [
      take(-6, [mark(BAQ48, [2, 48], 'word', { into: into([2, 123]) })]),
      take(-2, [mark(BAQ48, [2, 48], 'word', { into: into([2, 123], { also: [[3, 1]] as [number, number][] }) })]),
      take(-1, [mark(9000, [113, 3], 'word', { into: into([113, 5], { ending: true as const }) })]),
    ];
    expect(similarSlips(takes)).toEqual([
      { from: [2, 48], into: [2, 123], ending: false, times: 2, lastDay: day(-2), also: 1 },
      { from: [113, 3], into: [113, 5], ending: true, times: 1, lastDay: day(-1), also: 0 },
    ]);
  });
});

describe('Recite insights: the window', () => {
  it('counts the last 4 weeks, compares with the 4 before, and names words that cleared in it', () => {
    const records: MemoryRecord[] = [
      take(-40, [mark(KAHF22, [18, 22], 'word')], { accuracy: 0.95 }),
      take(-10, [], { accuracy: 0.99, secs: 60 }),
      take(-3, [], { accuracy: 0.99, secs: 90 }),
      take(-3, [mark(BAQ48, [2, 48], 'word')], { from: 400, to: 600, accuracy: 0.97 }),
      clear(-1, BAQ48, 'word'),
    ];
    const ins = recitationInsights(records, TODAY);
    expect(ins.from).toBe(day(-(WINDOW_DAYS - 1)));
    expect(ins).toMatchObject({ takes: 3, days: 2, secs: 270, mistakes: 1, earlierScore: 0.95 });
    // Al-Kahf 22's word cleared by the two right days (-10 and -3); Al-Baqarah 48's by Clear now.
    expect(ins.cleared).toEqual([
      { w: BAQ48, group: 'word', day: day(-1), byHand: true },
      { w: KAHF22, group: 'word', day: day(-3), byHand: false },
    ]);
    expect(ins.slipping).toEqual([]);
    expect(ins.last?.day).toBe(day(-3));
  });

  it('ignores forgotten takes', () => {
    const records: MemoryRecord[] = [take(-1, [mark(KAHF22, [18, 22], 'word')], { deleted: true })];
    const ins = recitationInsights(records, TODAY);
    expect(ins.takes).toBe(0);
    expect(ins.slipping).toEqual([]);
    expect(ins.last).toBeNull();
  });
});

describe('Recite insights: a passage', () => {
  it('says what Recite found in some words: takes there, the latest, words still marked, similar-ayah slips', () => {
    const records: MemoryRecord[] = [
      take(-5, [mark(BAQ48, [2, 48], 'word', { into: { w: 1900, ayah: [2, 123] } })], { from: 400, to: 600 }),
      take(-1, [mark(KAHF22, [18, 22], 'word')]),
    ];
    const baqarah = passageRecitation(records, 1, 6000, TODAY);
    expect(baqarah.takes).toBe(1);
    expect(baqarah.last?.from).toBe(400);
    expect(baqarah.stillMarked.map((w) => w.w)).toEqual([BAQ48]);
    expect(baqarah.similar).toHaveLength(1);
    const elsewhere = passageRecitation(records, 30000, 31000, TODAY);
    expect(elsewhere).toEqual({ takes: 0, last: null, stillMarked: [], similar: [] });
  });
});

describe('Recite insights: mistakes a page in long takes (RECITE-24)', () => {
  // Real pages here: a take's pages come from the word data, as the take's summary counts them.
  const words = quranWords();
  const start = (p: number) => words.pageRange(p)[0];
  const end = (p: number) => words.pageRange(p)[1] - 1;
  const at = (w: number, kind: Mark['kind'], extra: Partial<Mark> = {}): Mark => {
    const r = words.ref(w);
    return mark(w, [r.sura, r.ayah], kind, extra);
  };
  const long = (offset: number, first: number, last: number, marks: Mark[], over: Partial<TakeRecord> = {}) =>
    take(offset, marks, { from: start(first) + 3, to: end(last) - 3, ...over });

  it('pools the takes that touch 2 pages or more: their mistakes over their pages, each take’s by the share of each page recited', () => {
    const w = start(300) + 10;
    const takes = [
      // Pages 300–301: 3 mistakes.
      long(-1, 300, 301, [at(w, 'word'), at(w + 1, 'skipped'), at(w + 2, 'harakat')]),
      // Pages 300–302: 1 mistake.
      long(-2, 300, 302, [at(w, 'added')]),
      // One page: never counted, whatever its mistakes.
      long(-3, 300, 300, [at(w, 'word'), at(w + 1, 'word')]),
    ];
    expect(pagesReached(words, takes[0].from, takes[0].to)).toBe(2);
    const share = takePages(takes[0], words) + takePages(takes[1], words);
    // Three words short at each end: a little under 2 and 3 pages.
    expect(share).toBeGreaterThan(4.8);
    expect(share).toBeLessThan(5);
    expect(perPage(takes, words)).toEqual({ takes: 2, pages: share, mistakes: 4 });
    expect(PER_PAGE_FROM).toBe(2);
  });

  it('counts mistakes as the summary does (never Not clear or a tajweed note), and never a take kept without its final answer', () => {
    const w = start(400) + 5;
    const takes = [
      long(-1, 400, 401, [at(w, 'word'), at(w + 1, 'harakat', { sure: 'likely' }), at(w + 2, 'tajweed', { rule: 'ghunnah' })], { level: 'strict' }),
      long(-2, 400, 403, [at(w, 'word'), at(w + 1, 'word')], { unfinished: true }),
    ];
    expect(takeMistakes(takes[0])).toBe(1);
    expect(perPage(takes, words)).toEqual({ takes: 1, pages: takePages(takes[0], words), mistakes: 1 });
    expect(perPage([takes[1]], words)).toBeNull();
    expect(perPage([], words)).toBeNull();
  });

  it('is the window’s, for takes kept before this too (their first and last word were always kept), and waits for the word data', () => {
    const w = start(500) + 5;
    const records: MemoryRecord[] = [
      long(-3, 500, 501, [at(w, 'word')]),
      long(-WINDOW_DAYS - 2, 500, 503, [at(w, 'word'), at(w + 1, 'word')]),
      long(-1, 500, 501, [], { deleted: true }),
    ];
    const pagesOf = (i: number) => takePages(records[i] as TakeRecord, words);
    expect(recitationInsights(records, TODAY).perPage).toBeNull();
    expect(recitationInsights(records, TODAY, WINDOW_DAYS, words).perPage).toEqual({ takes: 1, pages: pagesOf(0), mistakes: 1 });
    expect(recitationInsights(records, TODAY, 90, words).perPage).toEqual({ takes: 2, pages: pagesOf(0) + pagesOf(1), mistakes: 3 });
  });
});
