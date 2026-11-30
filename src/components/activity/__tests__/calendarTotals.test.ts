// The month's four totals are one size (BEHAVIOUR.md ACT-18; the redesign audit's small fixes, Nov 29 2026: "On an SE “Memorized”
// is drawn smaller than the three labels beside it"): four in a row have the room their own words need, or they go two by two.
import { textWidth } from '../../../../jest/textWidth';
import { t } from '../../../i18n';
import { formatMinutesLong } from '../../../lib/activityFormat';
import { TOTALS_FOUR_ROOM, TOTALS_GAP, TOTALS_PAD, totalsTwoByTwo } from '../CalendarMonth';

jest.mock('../../../context/ThemeContext', () => ({ useTheme: () => ({ palette: {}, theme: {}, isDark: false }) }));

const ICON = 14 + 5;
const CHROME_MAX = 1.4;
/** A column as wide as its words: its icon and label, or its value. */
const column = (label: string, value: string, scale: number) => Math.max(ICON + textWidth(label, 'meta@13', scale), textWidth(value, 'title@17', scale));
const row = (pages: number, minutes: number, scale: number) =>
  column(t('activity.day.revised'), t('common.days', { count: 31 }), scale) +
  column(t('activity.day.memorized'), t('activity.calendar.plusPages', { count: pages }), scale) +
  column(t('activity.day.read'), formatMinutesLong(minutes), scale) +
  column(t('activity.day.notes'), '31', scale);

it('[ACT-18] four in a row fit at full size: a full month on an SE, a Pro and a Pro Max', () => {
  for (const width of [375, 393, 402, 430, 440])
    for (const size of [1, 1.12, 1.15, 1.19]) {
      if (totalsTwoByTwo(width, size)) continue;
      expect(row(99, 59 * 60 + 59, size)).toBeLessThanOrEqual(width - 2 * TOTALS_PAD - 3 * TOTALS_GAP);
    }
  expect(Math.ceil(row(99, 59 * 60 + 59, 1))).toBeLessThanOrEqual(TOTALS_FOUR_ROOM);
  // Four equal columns, as before, hadn't the room for "Memorized" on an SE: it shrank alone.
  expect(ICON + textWidth('Memorized', 'meta@13', 1)).toBeGreaterThan((375 - 2 * TOTALS_PAD - 3 * TOTALS_GAP) / 4);
});

it('[ACT-18] an SE has four in a row at the usual text, two by two above it; a zoomed SE always two by two; and from 1.2× every phone', () => {
  expect(totalsTwoByTwo(375, 1)).toBe(false);
  expect(totalsTwoByTwo(375, 1.12)).toBe(true);
  expect(totalsTwoByTwo(320, 1)).toBe(true);
  expect(totalsTwoByTwo(440, 1)).toBe(false);
  expect(totalsTwoByTwo(440, 1.12)).toBe(false);
  for (const width of [320, 375, 402, 440]) expect(totalsTwoByTwo(width, 1.2)).toBe(true);
  // Two by two, each half holds its label at the largest text.
  for (const width of [320, 375, 402, 440]) expect(column(t('activity.day.memorized'), '', CHROME_MAX)).toBeLessThanOrEqual((width - 2 * TOTALS_PAD - TOTALS_GAP) / 2);
});
