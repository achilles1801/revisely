import { monthsAtFirst, timelineMonths, type TimelineBlock, type TimelineItem } from '../timeline';
import { plainText } from '../../passages';

// An-Naml is pages 377–385; Ash-Shu'ara ends on 376.
const item = (day: string, ...pages: number[]): TimelineItem => ({ day, pages });
const shape = (b: TimelineBlock) =>
  b.kind === 'stretch'
    ? `${plainText(b.label)} ${b.first.slice(5)}..${b.last.slice(5)} ${b.days.map((d) => (d.marked ? Number(d.day.slice(8)) : '-')).join(' ')}`
    : b.kind === 'break'
      ? `break ${b.first.slice(5)}..${b.last.slice(5)} ${b.days}`
      : `today, last ${b.last.slice(5)}`;
const view = (items: TimelineItem[], today: string) => timelineMonths(items, today).map((m) => ({ month: m.month, pages: m.pages, blocks: m.blocks.map(shape) }));

describe('[MEM-14] the timeline', () => {
  it('ten days, then three weeks away: the stretches, then the break whole, and when they last memorized', () => {
    const items = [item('2026-11-01', 375), item('2026-11-03', 376), item('2026-11-04', 377), item('2026-11-07', 378), item('2026-11-08', 379)];
    expect(view(items, '2026-11-30')).toEqual([
      {
        month: '2026-11',
        pages: 5,
        blocks: ['today, last 11-08', 'break 11-09..11-29 21', 'An-Naml, 2nd to 3rd page 11-07..11-08 7 8', 'break 11-05..11-06 2', 'An-Naml, 1st page 11-04..11-04 4', 'Ash-Shu\'ara, last 2 pages 11-01..11-03 1 - 3'],
      },
    ]);
  });

  it('nothing memorized: nothing; one day only: that day', () => {
    expect(timelineMonths([], '2026-11-30')).toEqual([]);
    expect(view([item('2026-11-29', 377)], '2026-11-30')[0].blocks).toEqual(['today, last 11-29', 'An-Naml, 1st page 11-29..11-29 29']);
    // Memorized today: no "today" line and no break.
    expect(view([item('2026-11-30', 377)], '2026-11-30')[0].blocks).toEqual(['An-Naml, 1st page 11-30..11-30 30']);
  });

  it('every day of a month is a few stretches, not thirty rows', () => {
    const items = Array.from({ length: 30 }, (_, i) => item(`2026-11-${String(i + 1).padStart(2, '0')}`, 362 + i));
    const [m] = timelineMonths(items, '2026-11-30');
    expect(m.pages).toBe(30);
    expect(m.blocks.every((b) => b.kind === 'stretch')).toBe(true);
    expect(m.blocks.length).toBeLessThanOrEqual(6);
    expect(m.blocks.flatMap((b) => (b.kind === 'stretch' ? b.days : [])).length).toBe(30);
  });

  it('a break across months is said once, whole, and a month that is all break has no heading', () => {
    const months = timelineMonths([item('2026-08-20', 377), item('2026-11-10', 378)], '2026-11-10');
    expect(months.map((m) => m.month)).toEqual(['2026-11', '2026-08']);
    expect(months[0].blocks.map(shape)).toEqual(['An-Naml, 2nd page 11-10..11-10 10', 'break 08-21..11-09 81']);
    expect(months[1].blocks.map(shape)).toEqual(['An-Naml, 1st page 08-20..08-20 20']);
  });

  it('two items of one day are one day; a day after today is left out', () => {
    const months = timelineMonths([item('2026-11-10', 377), { day: '2026-11-10', pages: [378] }, item('2026-11-12', 379)], '2026-11-10');
    expect(months[0].blocks.map(shape)).toEqual(['An-Naml, first 2 pages 11-10..11-10 10']);
    expect(months[0].pages).toBe(2);
  });

  it('opens on this month, and on to the first with something in it', () => {
    expect(monthsAtFirst(timelineMonths([item('2026-11-10', 377), item('2026-10-10', 376)], '2026-11-12'))).toBe(1);
    expect(monthsAtFirst(timelineMonths([item('2026-10-10', 376), item('2026-09-10', 375)], '2026-11-12'))).toBe(2);
    expect(monthsAtFirst([])).toBe(0);
  });
});
