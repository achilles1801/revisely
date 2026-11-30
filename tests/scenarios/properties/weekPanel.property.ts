// The Activity page's panel (BEHAVIOUR.md ACT-45, ACT-46), for any day, week, phone and text size: a swipe lands on the same
// weekday, or today where that is still to come, always in the week shown and never past today; and every line of it has a whole
// phrase that fits, in English and Arabic, measured with the system font's own widths (jest/textWidth, jest/arabicWidth).
import fc from 'fast-check';
import { arabicWidth } from '../../../jest/arabicWidth';
import { textWidth, type ChromeStyle } from '../../../jest/textWidth';
import { ROW_MAX_SCALE } from '../../../src/lib/activityRowValues';
import { fittingLine, type Ladder } from '../../../src/lib/fittingLine';
import { countedDays, dateNames, landedDay, placeNames, startNames, weekBack, weekLines, weekNames, weeksBack, weekTimeLines } from '../../../src/lib/weekPanel';
import { hijriLabel } from '../../../src/lib/ramadanDates';
import { daysBetween, shiftDay } from '../../../src/lib/dayKeys';
import { CARD_PAD, FACT_GAP, FACT_MARK, PANEL_MARGIN, panelNarrow, RING } from '../../../src/components/activity/WeekPanel';
import { weeksDrawn } from '../../../src/components/activity/useWeekSwipe';
import { dayFacts } from '../../../src/components/activity/dayFacts';
import { i18n, t } from '../../../src/i18n';
import { runs } from './fixtures';

const days = fc.integer({ min: 0, max: 3650 }).map((n) => shiftDay('2021-01-01', n));
const weekday = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay();

describe('[ACT-46] the day a swipe lands on', () => {
  it('the same weekday in the week landed on, or today where it is still to come', () => {
    fc.assert(
      fc.property(days, fc.integer({ min: 0, max: 400 }), fc.integer({ min: 0, max: 400 }), fc.integer({ min: 0, max: 6 }), (today, from, to, column) => {
        const start = weekBack(today, from)[column];
        const landed = landedDay(start > today ? today : start, today, to);
        expect(weekBack(today, to)).toContain(landed);
        expect(landed <= today).toBe(true);
        expect(weeksBack(landed, today)).toBe(to);
        const same = weekBack(today, to)[weekday(start > today ? today : start)];
        expect(landed).toBe(same > today ? today : same);
      }),
      { numRuns: runs(400) },
    );
  });

  it('a week is its Sunday to its Saturday, each seven days before the next; this one holds today', () => {
    fc.assert(
      fc.property(days, fc.integer({ min: 0, max: 400 }), (today, back) => {
        const week = weekBack(today, back);
        expect(week).toHaveLength(7);
        expect(weekday(week[0])).toBe(0);
        expect(daysBetween(week[0], weekBack(today, 0)[0])).toBe(7 * back);
        if (back === 0) expect(week).toContain(today);
      }),
      { numRuns: runs(200) },
    );
  });

  it('the weeks drawn: the one shown, up to two before it and the one after, none past this week or before the account’s first', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 300 }), fc.integer({ min: 0, max: 300 }), (a, most) => {
        const back = Math.min(a, most);
        const drawn = weeksDrawn(back, most);
        expect(drawn).toContain(back);
        for (const b of drawn) expect(b >= 0 && b <= most && b <= back + 2 && b >= back - 1).toBe(true);
        expect(drawn).toEqual([...drawn].sort((x, y) => y - x));
        if (back < most) expect(drawn).toContain(back + 1);
        if (back > 0) expect(drawn).toContain(back - 1);
      }),
      { numRuns: runs(200) },
    );
  });
});

describe('[ACT-45] [ACT-31] the week’s count', () => {
  it('counts no day to come and none before the first revision', () => {
    fc.assert(
      fc.property(days, fc.integer({ min: 0, max: 30 }), fc.option(fc.integer({ min: 0, max: 300 })), (today, back, since) => {
        const from = since == null ? null : shiftDay(today, -since);
        const counted = countedDays(weekBack(today, back), today, from);
        for (const d of counted) expect(d <= today && (from == null || d >= from)).toBe(true);
        if (from == null && back > 0) expect(counted).toHaveLength(7);
      }),
      { numRuns: runs(200) },
    );
  });
});

describe('[ACT-45] no line of the panel is cut or wraps', () => {
  const sizes = [1, 1.12, 1.24, 1.35, ROW_MAX_SCALE];
  const widths = [320, 375, 390, 393, 402, 430, 440];
  for (const language of ['en', 'ar'] as const)
    describe(language === 'en' ? 'in English' : 'in Arabic', () => {
      beforeAll(() => i18n.changeLanguage(language));
      afterAll(() => i18n.changeLanguage('en'));
      const measure = language === 'ar' ? arabicWidth : textWidth;
      /** The phrase shown in `room` is whole and fits. */
      const fits = (lines: Ladder, style: ChromeStyle, scale: number, room: number, what: string) => {
        const w = (line: string) => measure(line, style, scale) * (style === 'figure@20' && scale > 1 ? 1.02 : 1);
        const said = fittingLine(lines, room, w)!;
        expect(lines).toContain(said);
        expect({ what, said, over: Math.max(0, Math.round((w(said) - room) * 10) / 10) }).toEqual({ what, said, over: 0 });
      };
      /** Each place a line stands, at every phone and text size. */
      const everywhere = (run: (p: { width: number; scale: number; narrow: boolean; inside: number; words: number }) => void) => {
        for (const width of widths)
          for (const scale of sizes) {
            const inside = width - 2 * (PANEL_MARGIN + CARD_PAD);
            run({ width, scale, narrow: panelNarrow(width, scale), inside, words: inside - RING.size - RING.gap });
          }
      };

      it('[ACT-45] the week’s name beside Month (and Today, where it is on that line), and its count beside Today where it isn’t', () => {
        everywhere(({ width, scale, narrow }) => {
          const month = measure(t('activity.oneTab.month'), 'gold@16', scale) + 2 + 16;
          const today = measure(t('common.today'), 'title@17', scale) * (13 / 17) + 24;
          const head = width - 32 - 12 - month - (narrow ? 0 : 12 + today);
          fits(weekNames('2026-11-30', 0), 'figure@20', scale, width - 32 - 12 - month, 'this week');
          for (let back = 1; back < 120; back++) fits(weekNames('2026-11-30', back), 'figure@20', scale, head, `${back} weeks back at ${width} ×${scale}`);
          for (const [done, of, read] of [[0, 1, 0], [1, 1, 5], [2, 2, 779], [3, 3, 65], [7, 7, 779], [6, 7, 0]]) fits(weekLines(done, of, read), 'meta@13', scale, width - 32 - (narrow ? 12 + today : 0), `the count at ${width} ×${scale}`);
          // With the week's time, and the › that opens how long today takes (ACT-52).
          for (const [done, of, spent] of [[0, 1, 0], [1, 1, 5], [2, 2, 779], [3, 3, 65], [7, 7, 1439], [6, 7, 0]]) fits(weekTimeLines(done, of, spent), 'meta@13', scale, width - 32 - 16 - (narrow ? 12 + today : 0), `the week's time at ${width} ×${scale}`);
        });
      });

      it('[ACT-45] the date beside its Hijri date (or over it, with little room)', () => {
        everywhere(({ width, scale, narrow, inside }) => {
          for (let k = 0; k < 370; k++) {
            const day = shiftDay('2026-11-30', -k);
            const hijri = hijriLabel(day, { start: '2026-02-18', eid: '2026-03-20' });
            const room = inside - 18 - 8 - (hijri && !narrow ? 13 + 5 + measure(hijri, 'meta@13', scale) + 8 : 0);
            fits(dateNames(day), 'title@17', scale, room, `${day} at ${width} ×${scale}`);
          }
        });
      });

      it('[ACT-45] where: any run of pages, and where today starts', () => {
        fc.assert(
          fc.property(fc.integer({ min: 1, max: 604 }), fc.integer({ min: 1, max: 120 }), (from, length) => {
            const pages = Array.from({ length: Math.min(length, 605 - from) }, (_, k) => from + k);
            everywhere(({ width, scale, words }) => {
              fits(placeNames(pages), 'body@15', scale, words, `pages ${pages[0]}+${pages.length} at ${width} ×${scale}`);
              fits(startNames(from, new Map()), 'body@15', scale, words, `starts at ${from} at ${width} ×${scale}`);
            });
          }),
          { numRuns: runs(60) },
        );
      });

      it('[ACT-45] the quiet facts: each on a line of its own at worst, whole', () => {
        for (const n of [1, 2, 3, 11, 88, 604])
          for (const stopped of [0, 1, n]) {
            const pages = Array.from({ length: n }, (_, i) => i + 1);
            const day = '2026-11-30';
            const facts = dayFacts(day, { revised: [{ day, countsFor: day, pages, assigned: pages, minutes: 779 }], memorized: [{ day, pages }], read: [{ day, pages, minutes: n === 3 ? null : 779 }], noteDays: new Set() } as never, n, { tests: n, stopped, pages } as never);
            everywhere(({ width, scale, words }) => {
              for (const lines of [[facts.revised!.minutes!], ...facts.extras.map((e) => e.lines)]) fits(lines, 'meta@13', scale, words - FACT_MARK - FACT_GAP, `"${lines[0]}" at ${width} ×${scale}`);
              fits([hijriLabel('2026-03-19', { start: '2026-02-18', eid: '2026-03-20' })!], 'meta@13', scale, words - FACT_MARK - FACT_GAP, `the Hijri date at ${width} ×${scale}`);
            });
          }
      });
    });
});
