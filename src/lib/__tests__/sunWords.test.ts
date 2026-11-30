// The sun's words: the boards' own (gaps-nov30-4/img), the cases they don't show, English and Arabic.
import { i18n } from '../../i18n/instance';
import { textWidth } from '../../../jest/textWidth';
import { shiftDay } from '../dayKeys';
import { plainText, NBSP } from '../passages';
import { roundsWords, sunLabel, sunRounds, sunWords, surahValue, surahWords } from '../sunWords';
import { sunBox, sunMiddle, sunRadii, type SunSays, type SunSurah } from '../sunView';

const TODAY = '2026-11-29';
const on = (k: number) => shiftDay(TODAY, k);
const s = (surah: number, days: number | null, next: string | null = on(11)): SunSurah => ({ surah, days, next });
const opts = { today: TODAY, perDay: 20, firstRoundUntil: null as string | null, todayLeft: true };
const said = (says: SunSays, o: Partial<typeof opts> = {}) => {
  const w = sunWords(says, { ...opts, ...o });
  return [plainText(w.title), ...w.lines.map(plainText), ...(w.action ? [`[${w.action.label}]`] : [])];
};
const late = (surahs: SunSurah[], o: Partial<Extract<SunSays, { kind: 'late' }>> = {}): SunSays => ({ kind: 'late', surahs, late: [1, 2, 3], by: on(21), outside: 0, ...o });
const away = (o: Partial<Extract<SunSays, { kind: 'away' }>> = {}): SunSays => ({ kind: 'away', days: 36, late: Array.from({ length: 433 }, (_, i) => i + 1), of: 453, by: on(23), outside: 0, ...o });

describe('as the boards have it', () => {
  it('nothing late', () => {
    expect(said({ kind: 'onTime', longest: s(43, 24, TODAY) })).toEqual(['Nothing is late', 'Az-Zukhruf has waited longest, 24 days.', 'It comes round today.']);
    expect(said({ kind: 'onTime', longest: s(87, 1, on(1)) })).toEqual(['Nothing is late', "Al-A'la has waited longest, 1 day.", 'It comes round tomorrow.']);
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
    expect(said(late([s(12, null)], { by: on(1) }))).toEqual(['Yusuf is late', 'Not revised yet.', 'It comes round by tomorrow.', '[Revise it first tomorrow]']);
    expect(said(late([s(12, 37)], { by: TODAY }))[2]).toBe('It comes round today.');
  });

  it('more than four: four named, the rest counted; a surah never revised says so', () => {
    const surahs = [s(2, null), s(12, 37), s(21, 32), s(36, 27), s(18, 26), s(19, 25)];
    expect(said(late(surahs))[1]).toBe('Al-Baqarah not revised yet, Yusuf 37 days, Al-Anbiya 32 days, Ya-Sin 27 days and 2 more.');
    expect(said(late(surahs.slice(0, 5)))[1]).toBe('Al-Baqarah not revised yet, Yusuf 37 days, Al-Anbiya 32 days, Ya-Sin 27 days and 1 more.');
  });

  it('more late pages than two days of the plan: no button that would make tomorrow enormous, but one surah always has it', () => {
    const pages = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
    expect(sunWords(late([s(12, 37), s(21, 32)], { late: pages(40) }), opts).action).toMatchObject({ kind: 'first', pages: pages(40) });
    expect(sunWords(late([s(12, 37), s(21, 32)], { late: pages(41) }), opts).action).toBeNull();
    expect(sunWords(late([s(2, 37)], { late: pages(48) }), opts).action).toMatchObject({ kind: 'first' });
  });

  it('pages the plan doesn’t hold are said to be out of it, and nothing says they come round', () => {
    const two = [s(12, 37), s(21, 32)];
    expect(said(late(two, { outside: 1 }))[2]).toBe('1 page isn’t in your plan. The rest come round by 20 December.');
    expect(said(late(two, { outside: 3, by: null }))[2]).toBe('They aren’t in your plan.');
    expect(said(late([s(12, 37, null)], { outside: 3, by: null }))[2]).toBe('It isn’t in your plan.');
    expect(said(away({ outside: 433, by: null }))[1]).toBe('They aren’t in your plan.');
    expect(said({ kind: 'onTime', longest: s(12, 24, null) })[2]).toBe('It isn’t in your plan.');
    expect(said({ kind: 'first', done: 1, of: 43, ends: null })[1]).toBe('They aren’t in your plan.');
  });

  it('over half late with today’s pages done, or nothing ever revised: never “0 days since you revised”', () => {
    expect(said(away({ days: 0 }), { todayLeft: false })).toEqual(['433 of 453 pages are late', 'Your plan brings everything round by 22 December.']);
    expect(said(away({ days: null }))[0]).toBe('Not revised yet');
    expect(said(away({ days: 1 }))[0]).toBe('1 day since you revised');
  });

  it('months in, what was added later: the first round isn’t the account’s', () => {
    expect(said({ kind: 'first', done: 253, of: 453, ends: on(8) }, { firstRoundUntil: on(-40) })).toEqual(['253 of 453 pages so far', 'The rest come round by 7 December.']);
    expect(said({ kind: 'first', done: 0, of: 1, ends: TODAY }, { firstRoundUntil: TODAY })).toEqual(['0 of 1 page so far', 'Your first time round ends today.']);
  });

  it('all of it revised today, part of it not revised yet, nothing memorized', () => {
    expect(said({ kind: 'onTime', longest: s(1, 0) })).toEqual(['Nothing is late', 'You revised all of it today.']);
    expect(said({ kind: 'onTime', longest: s(2, null, on(1)) })).toEqual(['Nothing is late', 'Al-Baqarah isn’t all revised yet.', 'It comes round tomorrow.']);
    expect(said({ kind: 'empty' })).toEqual(['Nothing memorized yet', 'What you memorize shows here, a ray a page.']);
    expect(surahWords(2, null, TODAY).lines).toEqual(['Not memorized.']);
  });

  it('a name and its days hold together; a date does', () => {
    expect(sunWords(late([s(12, 37), s(3, 32)]), opts).lines[0]).toBe(`Yusuf${NBSP}37${NBSP}days, Ali${NBSP}'Imran${NBSP}32${NBSP}days.`);
  });

  it('but a long one only holds its days: whole, it is wider than a small phone’s line at large text', () => {
    expect(sunWords(late([s(74, 365), s(12, 37)]), opts).lines[0]).toBe(`Al‑Muddaththir 365${NBSP}days, Yusuf${NBSP}37${NBSP}days.`);
    expect(sunWords(late([s(63, null), s(12, 37)]), opts).lines[0]).toBe(`Al‑Munafiqun not revised yet, Yusuf${NBSP}37${NBSP}days.`);
  });

  it('VoiceOver', () => {
    expect(sunLabel(3.5)).toBe('Your Qur’an, 3.5 times round');
    expect(sunLabel(0.28)).toBe('Your Qur’an, 28% of the first round');
    expect(sunLabel(null)).toBe('Your Qur’an');
    expect(surahValue(s(12, 37), true)).toBe('Yusuf, 37 days, late');
    expect(surahValue(s(12, null), true)).toBe('Yusuf, not revised yet, late');
    expect(surahValue(s(18, 0), false)).toBe('Al-Kahf, Revised today.');
  });
});

describe('in Arabic', () => {
  beforeAll(async () => void (await i18n.changeLanguage('ar')));
  afterAll(async () => void (await i18n.changeLanguage('en')));
  it('as the boards have it', () => {
    expect(said({ kind: 'onTime', longest: s(43, 24, TODAY) })).toEqual(['لا شيء متأخر', 'الزخرف الأطول انتظارًا، ٢٤ يومًا.', 'يحين دورها اليوم.']);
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

  it('as the boards: “times round” on a Pro Max and an SE, “rounds” on an SE with the button', () => {
    const at = (width: number, height: number, action: boolean, n = 3.5, fontScale = 1) => {
      const { inner } = sunRadii(sunBox({ width, height, fontScale, action }));
      const r = sunRounds(n);
      return sunMiddle(inner, r.text, r.units, { first: r.first, fontScale }).unit!.text;
    };
    expect(at(440, 760, true)).toBe('times round');
    expect(at(375, 471, false)).toBe('times round');
    expect(at(375, 471, false, 3.5, 1.4)).toBe('times round');
    expect(at(375, 471, true)).toBe('rounds');
    expect(at(440, 760, false, 0.28)).toBe('of the first round');
    expect(at(375, 471, true, 0.28)).toBe('of round 1');
  });
});
