// Insights' one chart (BEHAVIOUR.md ACT-41): which bars show their value and their label, for any number of bars and any
// pick. Values over every bar up to 7, else over the lit one; labels for every bar up to 10, else the ends and the pick,
// each in room of its own inside the chart, never two side by side or over each other past 10.
import fc from 'fast-check';
import { chartLayout, LABEL_WIDTH, labelLeft, labelRoom, LABELS_ALL_UP_TO, labelsAll, labelShown, litIndex, MAX_BAR_WIDTH, MIN_SLOTS, roughWidth, VALUES_ALL_UP_TO, valuesAll, valueShift, valueShown } from '../../../src/components/activity/TapChart';
import { arabicWidth } from '../../../jest/arabicWidth';
import { textWidth } from '../../../jest/textWidth';
import { runs } from './fixtures';

const chart = fc.integer({ min: 1, max: 60 }).chain((n) => fc.record({ n: fc.constant(n), picked: fc.option(fc.integer({ min: 0, max: n - 1 }), { nil: null }) }));

describe('[ACT-41] the chart’s values and labels', () => {
  it('a value over every bar up to 7, else over the lit one only: the pick, or the newest', () => {
    fc.assert(
      fc.property(chart, ({ n, picked }) => {
        const shown = Array.from({ length: n }, (_, i) => valueShown(n, i, picked));
        if (n <= VALUES_ALL_UP_TO) return shown.every(Boolean);
        const lit = litIndex(n, picked);
        return shown.filter(Boolean).length === 1 && shown[lit] && lit === (picked ?? n - 1);
      }),
      { numRuns: runs(300) },
    );
  });

  it('every label up to 10; past that the pick always, the ends unless within a label’s room of it, never two side by side', () => {
    fc.assert(
      fc.property(chart, fc.integer({ min: 1, max: 30 }), ({ n, picked }, room) => {
        const shown = Array.from({ length: n }, (_, i) => labelShown(n, i, picked, room));
        if (n <= LABELS_ALL_UP_TO) return shown.every(Boolean);
        if (picked != null && !shown[picked]) return false;
        for (const end of [0, n - 1]) if (shown[end] !== (end === picked || picked == null || Math.abs(end - picked) > room)) return false;
        for (let i = 1; i < n; i++) if (shown[i] && shown[i - 1]) return false;
        return shown.filter(Boolean).length <= 3;
      }),
      { numRuns: runs(300) },
    );
  });

  it('past 10 bars a label has room of its own, inside the chart, and never meets another (ACT-43: "31 Aug" was cut to its 3 pt slot)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 11, max: 60 }), fc.integer({ min: 240, max: 500 }), fc.double({ min: 1, max: 1.4, noNaN: true }), fc.integer({ min: 0, max: 59 }), (n, width, scale, p) => {
        const picked = p % n;
        const l = chartLayout(n, width);
        const step = l.slot + l.gap;
        const w = Math.min(width / 2, LABEL_WIDTH * scale);
        const room = labelRoom(step, w);
        const spans = Array.from({ length: n }, (_, i) => i)
          .filter((i) => labelShown(n, i, picked, room))
          .map((i) => labelLeft(i, l.lead, step, l.gap, w, width))
          .sort((a, b) => a - b);
        for (const left of spans) if (left < -1e-6 || left + w > width + 1e-6) return false;
        for (let i = 1; i < spans.length; i++) if (spans[i] < spans[i - 1] + w - 1e-6) return false;
        return true;
      }),
      { numRuns: runs(300) },
    );
  });

  it('a label or a value is never wider than the chart takes it to be: English months, days and values, Arabic months', () => {
    const en = [...'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' '), 'This wk', ...Array.from({ length: 31 }, (_, i) => `${i + 1}`)];
    for (const text of en) expect(textWidth(text, 'title@17') * (13 / 17)).toBeLessThanOrEqual(roughWidth(text, 1) + 0.01);
    const ar = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    for (const text of ar) expect(arabicWidth(text, 'title@17') * (13 / 17)).toBeLessThanOrEqual(roughWidth(text, 1) + 0.01);
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 9999 }), fc.boolean(), (n, tenths) => {
        const text = `+${tenths ? (n / 10).toFixed(1) : n}`;
        return textWidth(text, 'title@17') * (13 / 17) <= roughWidth(text, 1) + 0.01;
      }),
      { numRuns: runs(300) },
    );
  });

  it('every label under its bar only where each fits its slot; every value only where none meets the next; a value stays inside the chart', () => {
    const text = fc.constantFrom('1', '28', 'Nov', 'نوفمبر', 'أغسطس', '+1', '+404', '+88.5');
    fc.assert(
      fc.property(fc.array(text, { minLength: 1, maxLength: 14 }), fc.integer({ min: 240, max: 500 }), fc.double({ min: 1, max: 1.4, noNaN: true }), (texts, width, scale) => {
        const l = chartLayout(texts.length, width);
        const all = labelsAll(texts, l.slot, scale);
        if (all && (texts.length > LABELS_ALL_UP_TO || texts.some((x) => roughWidth(x, scale) * 0.6 > l.slot))) return false;
        const values = valuesAll(texts, l.slot + l.gap, scale);
        if (values && (texts.length > VALUES_ALL_UP_TO || texts.some((x) => roughWidth(x, scale) > l.slot + l.gap))) return false;
        return texts.every((x, i) => {
          const centre = (l.lead + i) * (l.slot + l.gap) + l.slot / 2;
          const w = roughWidth(x, scale);
          const at = centre + valueShift(centre, w, width);
          return at - w / 2 >= -1e-6 && at + w / 2 <= width + 1e-6;
        });
      }),
      { numRuns: runs(300) },
    );
  });

  it('never one block: a bar is never wider than the maximum, at least 7 slots, and they fit the width (Majd: "garbage ui")', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 120 }), fc.integer({ min: 280, max: 500 }), (n, width) => {
        const l = chartLayout(n, width);
        return (
          l.slots >= MIN_SLOTS &&
          l.slots === Math.max(n, MIN_SLOTS) &&
          l.lead === l.slots - n &&
          l.bar <= MAX_BAR_WIDTH &&
          l.bar > 0 &&
          l.bar <= l.slot &&
          l.slots * l.slot + (l.slots - 1) * l.gap <= width + 1e-6
        );
      }),
      { numRuns: runs(300) },
    );
  });
});
