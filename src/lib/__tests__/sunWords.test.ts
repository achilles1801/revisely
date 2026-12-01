// The sun's words: the boards' own (gaps-nov30-4/img), the cases they don't show, English and Arabic.
import { i18n } from '../../i18n/instance';
import { textWidth } from '../../../jest/textWidth';
import { sunRow } from '../activityRowValues';
import { shiftDay } from '../dayKeys';
import { plainText, NBSP } from '../passages';
import { roundsWords, sunLabel, sunRounds, sunWords, unitValue, unitWords } from '../sunWords';
import { sunBox, sunMiddle, sunRadii, type SunSays, type SunSurah } from '../sunView';

const TODAY = '2026-11-29';
const on = (k: number) => shiftDay(TODAY, k);
const s = (surah: number, days: number | null, next: string | null = on(11), state: SunSurah['state'] = days == null ? 'never' : 'dated'): SunSurah => ({ surah, days, state, next });
/** A surah's Last revised row, as the sentence has it. */
const rowOf = ({ surah, days, state }: SunSurah) => {
  const oldest = { page: 1, last: null, state, wait: days ?? Infinity };
  return { view: 'surah' as const, number: surah, pages: [oldest], oldest, total: 1 };
};
/** What is lit, a surah. */
const surahWords = (surah: number, info: SunSurah | null, today: string) =>
  unitWords('surah', surah, info && rowOf(info), new Map([[1, { page: 1, next: info?.next ?? null } as never]]), today);
const surahValue = (info: SunSurah, late: boolean) => unitValue(rowOf(info), late, { n: info.surah, of: 114 });
const opts = { today: TODAY, perDay: 20, firstRoundUntil: null as string | null, todayLeft: true };
const said = (says: SunSays, o: Partial<typeof opts> = {}) => {
  const w = sunWords(says, { ...opts, ...o });
  return [plainText(w.title), ...w.lines.map(plainText), ...(w.action ? [`[${w.action.label}]`] : [])];
};
const late = (surahs: SunSurah[], o: Partial<Extract<SunSays, { kind: 'late' }>> = {}): SunSays => ({ kind: 'late', surahs, late: [1, 2, 3], by: on(21), outside: [], ...o });
const away = (o: Partial<Extract<SunSays, { kind: 'away' }>> = {}): SunSays => ({ kind: 'away', days: 36, late: Array.from({ length: 433 }, (_, i) => i + 1), of: 453, surahs: [s(2, 36), s(3, 36)], by: on(23), outside: [], ...o });

describe('as the boards have it', () => {
  it('nothing late', () => {
    expect(said({ kind: 'onTime', plan: true, longest: s(43, 24, TODAY) })).toEqual(['Nothing is late', 'Az-Zukhruf has waited longest, 24 days.', 'It comes round today.']);
    expect(said({ kind: 'onTime', plan: true, longest: s(87, 1, on(1)) })).toEqual(['Nothing is late', "Al-A'la has waited longest, 1 day.", 'It comes round tomorrow.']);
  });

  it('three late', () => {
    expect(said(late([s(12, 37), s(21, 32), s(36, 27)]))).toEqual([
      '3 surahs are late',
      'Yusuf 37 days, Al-Anbiya 32 days, Ya-Sin 27 days.',
      'They all come round by 20 December.',
      '[Revise these first tomorrow]',
    ]);
  });

  it('away', () => {
    expect(said(away())).toEqual(['36 days since you revised', 'Your plan brings everything round by 22 December.', '[Start with today’s pages]']);
  });

  it('the first time round', () => {
    expect(said({ kind: 'first', done: 12, of: 43, ends: on(8) }, { firstRoundUntil: on(8) })).toEqual(['12 of 43 pages so far', 'Your first time round ends on 7 December.']);
  });

  it('a finger on a surah, and on the middle', () => {
    expect(surahWords(18, s(18, 10, on(14)), TODAY)).toEqual({ title: 'Al‑Kahf', lines: ['Revised 10 days ago.', `It comes round on 13${NBSP}December.`] });
    const middle = roundsWords(3.5, '2026-08-31');
    expect([middle.title, ...middle.lines.map(plainText)]).toEqual(['3.5 times round', 'All you’ve memorized, since 31 August.']);
  });

  it('the middle', () => {
    expect(sunRounds(3.5)).toMatchObject({ text: '3.5', share: 0.5, first: false });
    expect(sunRounds(0.28)).toMatchObject({ text: '28%', share: 0.28, first: true });
    expect(sunRounds(21.37).text).toBe('21');
    expect(sunRounds(3.04)).toMatchObject({ text: '3' });
    expect(sunRounds(0.996)).toMatchObject({ text: '1', first: false });
    expect(sunRounds(1).units.map((u) => u.text)).toEqual(['time round', 'round']);
    expect(sunRounds(1.2).units[0].text).toBe('times round');
    expect(sunRounds(0).text).toBe('0%');
  });
});

describe('the cases the boards don’t show', () => {
  it('one surah late, and never revised', () => {
    expect(said(late([s(12, 37)]))).toEqual(['Yusuf is late', 'Revised 37 days ago.', 'It comes round by 20 December.', '[Revise it first tomorrow]']);
    expect(said(late([s(12, null)], { by: on(1) }))).toEqual(['Yusuf is late', 'Never revised.', 'It comes round by tomorrow.', '[Revise it first tomorrow]']);
    expect(said(late([s(12, 37)], { by: TODAY }))[2]).toBe('It comes round today.');
  });

  it('never revised is said as Last revised says it: a short plan makes a page late inside its 30 days', () => {
    expect(said(late([s(12, null, on(1), 'notYet'), s(2, null), s(3, 9)]))[1]).toBe("Yusuf not revised yet, Al-Baqarah never revised, Ali 'Imran 9 days.");
    expect(surahWords(12, s(12, null, on(1), 'notYet'), TODAY).lines[0]).toBe('Not revised yet.');
    expect(surahWords(12, s(12, null), TODAY).lines[0]).toBe('Never revised.');
  });

  it('more than four: four named, the rest counted', () => {
    const surahs = [s(2, null), s(12, 37), s(21, 32), s(36, 27), s(18, 26), s(19, 25)];
    expect(said(late(surahs))[1]).toBe('Al-Baqarah never revised, Yusuf 37 days, Al-Anbiya 32 days, Ya-Sin 27 days and 2 more.');
    expect(said(late(surahs.slice(0, 5)))[1]).toBe('Al-Baqarah never revised, Yusuf 37 days, Al-Anbiya 32 days, Ya-Sin 27 days and 1 more.');
  });

  it('all of them never revised: said once', () => {
    const never = (n: number) => Array.from({ length: n }, (_, i) => s(67 + i, null));
    expect(said(late(never(11)))[1]).toBe("Al-Mulk, Al-Qalam, Al-Haqqah, Al-Ma'arij and 7 more were never revised.");
    expect(said(late(never(5)))[1]).toBe("Al-Mulk, Al-Qalam, Al-Haqqah, Al-Ma'arij and 1 more were never revised.");
    expect(said(late(never(2)))[1]).toBe('Al-Mulk and Al-Qalam were never revised.');
    // One of them has a date, or is inside its first 30 days: each says its own.
    expect(said(late([...never(2), s(12, 9)]))[1]).toBe('Al-Mulk never revised, Al-Qalam never revised, Yusuf 9 days.');
    expect(said(late([s(67, null), s(68, null, on(1), 'notYet')]))[1]).toBe('Al-Mulk never revised, Al-Qalam not revised yet.');
  });

  it('a count, and the words after a name, are never broken across lines', () => {
    const line = sunWords(late([s(2, null), s(12, 37), s(21, 32), s(36, 27), s(18, 26)]), opts).lines[0];
    expect(line).toContain(`and${NBSP}1${NBSP}more.`);
    expect(line).toContain(`Al‑Baqarah never${NBSP}revised`);
  });

  it('the button puts two days’ worth of pages first at most, or 20 where that is more; one surah is no exception', () => {
    const pages = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
    const action = (n: number, perDay: number, surahs = [s(12, 37), s(21, 32)]) => sunWords(late(surahs, { late: pages(n) }), { ...opts, perDay }).action;
    expect(action(40, 20)).toMatchObject({ kind: 'first', pages: pages(40) });
    expect(action(41, 20)).toBeNull();
    expect(action(20, 2)).toMatchObject({ kind: 'first' });
    expect(action(21, 2)).toBeNull();
    // Al-Baqarah at five pages a day would put 48 pages on tomorrow.
    expect(action(48, 5, [s(2, 37)])).toBeNull();
  });

  it('late surahs the plan doesn’t hold come first, counted as surahs, and nothing says they come round', () => {
    const [yusuf, anbiya, luqman] = [s(12, 37), s(21, 32), s(31, 30)];
    expect(said(late([yusuf, anbiya, luqman], { outside: [luqman] }))[2]).toBe('Luqman isn’t in your plan. The others come round by 20 December.');
    expect(said(late([yusuf, luqman], { outside: [luqman] }))[2]).toBe('Luqman isn’t in your plan. The other comes round by 20 December.');
    expect(said(late([yusuf, anbiya, luqman], { outside: [anbiya, luqman], by: on(1) }))[2]).toBe('2 of them aren’t in your plan. The other comes round by tomorrow.');
    expect(said(late([yusuf, anbiya], { outside: [yusuf, anbiya], by: null }))[2]).toBe('They aren’t in your plan.');
    expect(said(late([s(12, 37, null)], { outside: [yusuf], by: null }))[2]).toBe('It isn’t in your plan.');
    expect(said(away({ outside: [s(2, 36)] }))[1]).toBe('Al-Baqarah isn’t in your plan. The other comes round by 22 December.');
    expect(said(away({ outside: [s(2, 36), s(3, 36)], by: null }))[1]).toBe('They aren’t in your plan.');
    expect(said({ kind: 'onTime', plan: true, longest: s(12, 24, null) })[2]).toBe('It isn’t in your plan.');
    expect(said({ kind: 'first', done: 1, of: 43, ends: null })[1]).toBe('They aren’t in your plan.');
  });

  it('with no plan nothing can be called on time: its title says so, then the longest wait, and no more', () => {
    expect(said({ kind: 'onTime', plan: false, longest: s(43, 24, null) })).toEqual(['Nothing is in your plan', 'Az-Zukhruf has waited longest, 24 days.']);
    expect(said({ kind: 'onTime', plan: false, longest: s(43, 0, null) })).toEqual(['Nothing is in your plan', 'You revised all of it today.']);
  });

  it('over half late and something revised today or yesterday: what is on time, not what is late; nothing ever revised', () => {
    expect(said(away({ days: 0 }), { todayLeft: false })).toEqual(['20 of 453 pages are on time', 'Your plan brings everything round by 22 December.']);
    expect(said(away({ days: 1 }))[0]).toBe('20 of 453 pages are on time');
    expect(said(away({ days: 2 }))[0]).toBe('2 days since you revised');
    expect(said(away({ days: 0, of: 453, late: Array.from({ length: 452 }, (_, i) => i + 1) }))[0]).toBe('1 of 453 pages is on time');
    expect(said(away({ days: null }))[0]).toBe('Not revised yet');
  });

  it('months in, what was added later: the first round isn’t the account’s', () => {
    expect(said({ kind: 'first', done: 253, of: 453, ends: on(8) }, { firstRoundUntil: on(-40) })).toEqual(['253 of 453 pages so far', 'The rest come round by 7 December.']);
    expect(said({ kind: 'first', done: 0, of: 1, ends: TODAY }, { firstRoundUntil: TODAY })).toEqual(['0 of 1 page so far', 'Your first time round ends today.']);
  });

  it('all of it revised today, part of it not revised yet, nothing memorized', () => {
    expect(said({ kind: 'onTime', plan: true, longest: s(1, 0) })).toEqual(['Nothing is late', 'You revised all of it today.']);
    expect(said({ kind: 'onTime', plan: true, longest: s(2, null, on(1)) })).toEqual(['Nothing is late', 'Al-Baqarah isn’t all revised yet.', 'It comes round tomorrow.']);
    expect(said({ kind: 'empty' })).toEqual(['Nothing memorized yet', 'Every page you memorize becomes a ray here.']);
    expect(surahWords(2, null, TODAY).lines).toEqual(['Not memorized.']);
  });

  it('a name and its days hold together; a date does', () => {
    expect(sunWords(late([s(12, 37), s(3, 32)]), opts).lines[0]).toBe(`Yusuf${NBSP}37${NBSP}days, Ali${NBSP}'Imran${NBSP}32${NBSP}days.`);
  });

  it('but a long one only holds its days: whole, it is wider than a small phone’s line at large text', () => {
    expect(sunWords(late([s(74, 365), s(12, 37)]), opts).lines[0]).toBe(`Al‑Muddaththir 365${NBSP}days, Yusuf${NBSP}37${NBSP}days.`);
    expect(sunWords(late([s(63, null), s(12, 37)]), opts).lines[0]).toBe(`Al‑Munafiqun never${NBSP}revised, Yusuf${NBSP}37${NBSP}days.`);
  });

  it('VoiceOver', () => {
    expect(sunLabel(3.5)).toBe('Your Qur’an, 3.5 times round');
    expect(sunLabel(0.28)).toBe('Your Qur’an, 28% of the first round');
    expect(sunLabel(null)).toBe('Your Qur’an');
    expect(surahValue(s(12, 37), true)).toBe('Yusuf, 37 days, late, 12 of 114');
    expect(surahValue(s(12, null), true)).toBe('Yusuf, Never revised, late, 12 of 114');
    expect(surahValue(s(12, null, null, 'notYet'), true)).toBe('Yusuf, Not revised yet, late, 12 of 114');
    expect(surahValue(s(18, 0), false)).toBe('Al-Kahf, Revised today, 18 of 114');
  });
});

describe('Coverage’s row says the title in short', () => {
  const row = (says: SunSays) => {
    const r = sunRow(says);
    return r ? `${r.figure} ${r.unit}` : null;
  };
  it('in every state, and its name alone where there is nothing to say', () => {
    expect(row(late([s(12, 37), s(21, 32), s(36, 27)], { late: Array.from({ length: 25 }, (_, i) => i + 1) }))).toBe('3 surahs late');
    expect(row(late([s(12, 37)]))).toBe('1 surah late');
    expect(row({ kind: 'onTime', plan: true, longest: s(43, 24) })).toBe('None late');
    expect(row(away())).toBe('5 weeks away');
    expect(row(away({ days: 9 }))).toBe('9 days away');
    for (const days of [0, 1]) expect(row(away({ days }))).toBe('20 pages on time');
    expect(row({ kind: 'first', done: 12, of: 43, ends: on(8) })).toBe('12 of 43 pages');
    expect([row(away({ days: null })), row({ kind: 'onTime', plan: false, longest: s(43, 24, null) }), row({ kind: 'empty' })]).toEqual([null, null, null]);
    // Never red: it says how it stands, it doesn't scold.
    expect(sunRow(away({ days: 9 }))!.red).toBeUndefined();
  });
});

describe('in Arabic', () => {
  beforeAll(async () => void (await i18n.changeLanguage('ar')));
  afterAll(async () => void (await i18n.changeLanguage('en')));
  it('as the boards have it', () => {
    expect(said({ kind: 'onTime', plan: true, longest: s(43, 24, TODAY) })).toEqual(['لا شيء متأخر', 'الزخرف الأطول انتظارًا، ٢٤ يومًا.', 'يحين دورها اليوم.']);
    expect(said(late([s(12, 37), s(21, 32), s(36, 27)]))).toEqual([
      '٣ سور متأخرة',
      'يوسف ٣٧ يومًا، الأنبياء ٣٢ يومًا، يس ٢٧ يومًا.',
      'يحين دورها كلها بحلول ٢٠ ديسمبر.',
      '[راجعها أولًا غدًا]',
    ]);
    expect(sunRounds(3.5)).toMatchObject({ text: '٣٫٥', units: [{ text: 'دورات' }, { text: 'دورات' }] });
    expect(sunRounds(0.28).text).toBe('٢٨٪');
    expect(roundsWords(3.5, '2026-08-31').title).toBe('٣٫٥ دورات');
  });
  it('no digit is Western and no day count is a digit for one or two', () => {
    const all = [
      ...said(late([s(12, 1), s(21, 2), s(36, 3), s(18, 11), s(19, 100), s(20, 5)])),
      ...said(away({ days: 2 })),
      ...said({ kind: 'first', done: 2, of: 5, ends: on(2) }, { firstRoundUntil: on(9) }),
      ...surahWords(18, s(18, 12, on(14)), TODAY).lines,
      sunLabel(1.2),
    ];
    for (const line of all) expect(line).not.toMatch(/[0-9]/);
    expect(said(late([s(12, 1), s(21, 2)]))[1]).toBe('يوسف يوم واحد، الأنبياء يومان.');
  });
});

describe('the middle’s words fit in it', () => {
  const measured = (text: string) => textWidth(text, 'meta@13') / 13;
  it('each phrase’s width is what it is drawn at, or a little more', () => {
    for (const n of [0.28, 1, 1.4, 3.5, 12])
      for (const u of sunRounds(n).units) {
        expect(u.em).toBeGreaterThanOrEqual(measured(u.text));
      }
  });

  it('on every phone and text size there are words, the number is clear of them and both are inside the rim', () => {
    for (const width of [320, 360, 375, 390, 402, 412, 440, 820])
      for (const height of [380, 471, 560, 678, 760])
        for (const fontScale of [1, 1.12, 1.4, 3.1])
          for (const action of [false, true]) {
            const box = sunBox({ width, height, fontScale, action });
            const { inner, outer } = sunRadii(box);
            expect(box).toBeLessThanOrEqual(width);
            expect(2 * (outer + 11)).toBeLessThanOrEqual(box);
            for (const n of [0, 0.28, 0.99, 1, 3.5, 9.9, 21, 128]) {
              const r = sunRounds(n);
              const m = sunMiddle(inner, r.text, r.units, { first: r.first, fontScale });
              expect(m.unit).not.toBeNull();
              const wide = textWidth(r.text, 'figure@20', m.size / 20) - (r.text.length - 1);
              const half = wide / 2;
              expect(Math.hypot(half, m.size * 0.72 - m.baseline)).toBeLessThan(inner - 8);
              // The words' top (their ascenders) is under the number's baseline.
              expect(m.unit!.baseline - m.unit!.size * 0.8).toBeGreaterThan(m.baseline);
              expect(Math.hypot((measured(m.unit!.text) * m.unit!.size) / 2, m.unit!.baseline)).toBeLessThan(inner - 7);
            }
          }
  });

  it('as the boards: “times round” on a Pro Max and an SE, “rounds” on an SE with the button or larger text', () => {
    const at = (width: number, height: number, action: boolean, n = 3.5, fontScale = 1) => {
      const { inner } = sunRadii(sunBox({ width, height, fontScale, action }));
      const r = sunRounds(n);
      return sunMiddle(inner, r.text, r.units, { first: r.first, fontScale }).unit!.text;
    };
    expect(at(440, 760, true)).toBe('times round');
    expect(at(375, 471, false)).toBe('times round');
    expect(at(375, 471, false, 3.5, 1.4)).toBe('rounds');
    expect(at(375, 471, true)).toBe('rounds');
    expect(at(440, 760, false, 0.28)).toBe('of the first round');
    expect(at(375, 471, true, 0.28)).toBe('of round 1');
  });
});

describe('[ACT-54] what is lit, in Arabic', () => {
  afterEach(() => i18n.changeLanguage('en'));
  const row = (view: 'juz' | 'surah' | 'page', number: number, wait: number | null, state: 'dated' | 'never' = 'dated') => {
    const p = { page: 285, last: null, state, wait: wait ?? Infinity };
    return { view, number, pages: [p], oldest: p, total: 1 };
  };
  it('a juz is masculine and a surah or a page feminine; in English they read the same', async () => {
    const say = (view: 'juz' | 'surah' | 'page', wait: number | null, next: string | null) =>
      unitWords(view, view === 'juz' ? 15 : view === 'surah' ? 17 : 285, row(view, 15, wait, wait == null ? 'never' : 'dated'), new Map([[285, { page: 285, next } as never]]), '2026-11-30').lines;
    const all = () => (['juz', 'surah', 'page'] as const).map((v) => [...say(v, 5, '2026-12-03'), ...say(v, 1, '2026-12-01'), ...say(v, null, null), ...unitWords(v, 3, null, new Map(), '2026-11-30').lines]);
    const en = all();
    expect(en[1]).toEqual(en[0]);
    expect(en[2]).toEqual(en[0]);
    await i18n.changeLanguage('ar');
    const [juz, surah, page] = all();
    expect(page).toEqual(surah);
    // Not one of a juz's lines is a surah's.
    expect(juz.filter((line) => surah.includes(line))).toEqual([]);
    expect(juz.map(plainText)).toEqual(['راجعته قبل ٥ أيام.', 'يحين دوره في ٣ ديسمبر.', 'راجعته أمس.', 'يحين دوره غدًا.', 'لم يُراجَع قط.', 'ليس في خطتك.', 'ليس محفوظًا.'].map(plainText));
    expect(unitValue(row('juz', 15, 37), true, { n: 15, of: 30 })).toMatch(/متأخر، ١٥ من ٣٠$/);
    expect(unitValue(row('surah', 17, 37), true, { n: 17, of: 114 })).toMatch(/متأخرة، ١٧ من ١١٤$/);
  });
});
