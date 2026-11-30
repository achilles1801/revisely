import { monthsAtFirst, timelineMonths, type TimelineBlock, type TimelineItem, type TimelineSession } from '../timeline';
import { plainText } from '../../passages';

// An-Naml is pages 377–385; Ash-Shu'ara ends on 376.
const item = (day: string, ...pages: number[]): TimelineItem => ({ day, pages });
const shape = (b: TimelineBlock) =>
  b.kind === 'stretch'
    ? `${plainText(b.label ?? 'no place')} ${b.first.slice(5)}..${b.last.slice(5)} ${b.days.map((d) => ({ marked: `${Number(d.day.slice(8))}`, worked: `(${Number(d.day.slice(8))})`, off: 'off', empty: '-' })[d.state]).join(' ')}`
    : b.kind === 'break'
      ? `break ${b.first.slice(5)}..${b.last.slice(5)} ${b.days}`
      : `today, last ${b.last?.slice(5) ?? 'never'}`;
const view = (items: TimelineItem[], today: string, sessions: TimelineSession[] = []) => timelineMonths(items, today, sessions).map((m) => ({ month: m.month, pages: m.pages, blocks: m.blocks.map(shape) }));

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

describe('[MEM-14] [MEM-19] a day worked on with nothing marked', () => {
  const on = (day: string, ...pages: number[]): TimelineSession => ({ id: `${day}-${pages.join()}`, day, pages });
  const blocks = (items: TimelineItem[], sessions: TimelineSession[], today = '2026-11-30') => view(items, today, sessions)[0].blocks;

  it('inside a stretch, before it and after it, it is a day of it', () => {
    const items = [item('2026-11-02', 377), item('2026-11-03', 377), item('2026-11-06', 378), item('2026-11-08', 378)];
    expect(blocks(items, [on('2026-11-01', 377), on('2026-11-07', 378)], '2026-11-08')).toEqual(['An-Naml, 2nd page 11-06..11-08 6 (7) 8', 'break 11-04..11-05 2', 'An-Naml, 1st page 11-01..11-03 (1) 2 3']);
    const m = timelineMonths(items, '2026-11-08', [on('2026-11-01', 377), on('2026-11-07', 378)])[0];
    expect(m.blocks.map((b) => (b.kind === 'stretch' ? b.worked : null))).toEqual([1, null, 1]);
    // After the last day marked: "Last memorized" stays that day.
    expect(blocks(items, [on('2026-11-09', 379)], '2026-11-10')[0]).toBe('today, last 11-08');
    expect(blocks(items, [on('2026-11-09', 379)], '2026-11-10')[1]).toBe('An-Naml, 2nd page 11-06..11-09 6 - 8 (9)');
  });
  it('it is never in a break, and cuts one in two', () => {
    expect(blocks([item('2026-11-01', 377), item('2026-11-20', 378)], [on('2026-11-10', 377)], '2026-11-20')).toEqual([
      'An-Naml, 2nd page 11-20..11-20 20',
      'break 11-11..11-19 9',
      'An-Naml, 1st page 11-10..11-10 (10)',
      'break 11-02..11-09 8',
      'An-Naml, 1st page 11-01..11-01 1',
    ]);
  });
  it('the day before a new surah’s first mark belongs to that surah, not the one finished', () => {
    const items = [item('2026-11-01', 376), item('2026-11-03', 377)];
    expect(blocks(items, [on('2026-11-02', 377)], '2026-11-03')).toEqual(['An-Naml, 1st page 11-02..11-03 (2) 3', 'Ash-Shu\'ara, last page 11-01..11-01 1']);
  });
  it('only ever worked on: no last day, its own stretch by its pages; none held a minute, no place', () => {
    expect(blocks([], [on('2026-11-28', 378), on('2026-11-28', 377)])).toEqual(['today, last never', 'break 11-29..11-29 1', 'An-Naml, first 2 pages 11-28..11-28 (28)']);
    expect(blocks([], [on('2026-11-30')])).toEqual(['no place 11-30..11-30 (30)']);
  });
  it('a mark that day is what shows, and a month’s pages are only what was marked', () => {
    const m = timelineMonths([item('2026-11-30', 377)], '2026-11-30', [on('2026-11-30', 378), on('2026-11-29', 377)])[0];
    expect(m.blocks.map(shape)).toEqual(['An-Naml, 1st page 11-29..11-30 (29) 30']);
    expect(m.pages).toBe(1);
  });
  it('two sessions of a day are one day; one after today is left out; thirty days worked on are one stretch', () => {
    expect(blocks([item('2026-11-29', 377)], [on('2026-11-30', 378), on('2026-11-30', 378), on('2026-12-02', 378)])).toEqual(['An-Naml, 1st page 11-29..11-30 29 (30)']);
    const days = Array.from({ length: 30 }, (_, i) => on(`2026-11-${String(i + 1).padStart(2, '0')}`, 377));
    const m = timelineMonths([], '2026-11-30', days)[0];
    expect(m.blocks.length).toBe(1);
    expect(m.blocks[0].kind === 'stretch' && m.blocks[0].worked).toBe(30);
    expect(m.pages).toBe(0);
  });
});

describe('[MEM-14] [MEM-18] days off', () => {
  // 1 November 2026 was a Sunday: Fridays and Saturdays off.
  const off = (day: string) => [5, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay());
  const blocks = (items: TimelineItem[], today: string, sessions: TimelineSession[] = []) => timelineMonths(items, today, sessions, off).flatMap((m) => m.blocks.map(shape));
  it('stay in their stretch, both of them and with one other empty day, and are counted', () => {
    const items = [item('2026-11-04', 377), item('2026-11-05', 377), item('2026-11-08', 378), item('2026-11-09', 378)];
    expect(blocks(items, '2026-11-09')).toEqual(['An-Naml, first 2 pages 11-04..11-09 4 5 off off 8 9']);
    expect(timelineMonths(items, '2026-11-09', [], off)[0].blocks[0]).toMatchObject({ off: 2 });
    // Thursday empty before them.
    expect(blocks([items[0], items[2]], '2026-11-08')).toEqual(['An-Naml, first 2 pages 11-04..11-08 4 - off off 8']);
  });
  it('are never the beginning or the end of a break, nor a break by themselves', () => {
    expect(blocks([item('2026-11-04', 377), item('2026-11-16', 378)], '2026-11-16')).toEqual([
      'An-Naml, 2nd page 11-16..11-16 16',
      'break 11-05..11-15 11',
      'An-Naml, 1st page 11-04..11-04 4',
    ]);
    // Marked Thursday; the break is Sunday to Tuesday.
    expect(blocks([item('2026-11-05', 377), item('2026-11-11', 378)], '2026-11-11')[1]).toBe('break 11-08..11-10 3');
    // Another surah after a weekend: no break between.
    expect(blocks([item('2026-11-05', 376), item('2026-11-08', 377)], '2026-11-08')).toEqual(['An-Naml, 1st page 11-08..11-08 8', 'Ash-Shu\'ara, last page 11-05..11-05 5']);
    // Off since they last memorized: today, and no break.
    expect(blocks([item('2026-11-05', 377)], '2026-11-07')).toEqual(['today, last 11-05', 'An-Naml, 1st page 11-05..11-05 5']);
  });
  it('worked on or marked, a day off is what it was', () => {
    expect(blocks([item('2026-11-05', 377), item('2026-11-07', 378)], '2026-11-07', [{ id: 'a', day: '2026-11-06', pages: [378] }])).toEqual(['An-Naml, first 2 pages 11-05..11-07 5 (6) 7']);
  });
});
