// A session of a day Keep daily amount filled with carried pages (SESS-7, D1: Majd, Nov 7 2026):
// its pages are credited to the days they were missed, and they are still what the day revised.
import { buildActivityItems, ownRevised, revisedAheadFor, revisionItem } from '../activityItems';
import type { RevisionLog } from '../../types';

const log = (extra: Partial<RevisionLog>): RevisionLog => ({
  id: '2026-11-05',
  date: '2026-11-05',
  pagesRevised: [],
  pagesSkipped: [],
  weaknessUpdates: [],
  durationMinutes: 12,
  ...extra,
});

describe('[SESS-7] a session of a day filled with carried pages', () => {
  it('says it revised them, not "0 of 6"', () => {
    const filled = log({ assignedPages: [583, 584, 585, 586, 587, 588], ahead: { '2026-11-03': [583, 584, 585], '2026-11-04': [586, 587, 588] } });
    const item = revisionItem(filled);
    expect(item.title).toBe('Revised 6 pages');
    expect(item.done).toBe(true);
    expect(ownRevised(filled)).toEqual([583, 584, 585, 586, 587, 588]);
    // Half of them: "3 of 6", not done.
    const half = log({ assignedPages: [583, 584, 585, 586, 587, 588], ahead: { '2026-11-03': [583, 584, 585] } });
    expect(revisionItem(half).title).toBe('Revised 3 of 6 pages');
    expect(revisionItem(half).done).toBe(false);
  });

  it('a day with pages of its own still counts only those (the carried pages count for their days)', () => {
    const partial = log({ assignedPages: [587, 588, 589], pagesRevised: [587, 588, 589], ahead: { '2026-11-04': [585, 586] } });
    expect(revisionItem(partial).title).toBe('Revised 3 pages');
    expect(ownRevised(partial)).toEqual([587, 588, 589]);
  });
});

// Majd, Dec 14 2026: one page revised ahead on Saturday, the nine left on Sunday, read "9/10".
describe('[ACT-32] [AHEAD-2] a session of a day one of whose pages was revised ahead', () => {
  const plan = [573, 574, 575, 576, 577, 578, 579, 580, 581, 582];
  const sat = log({ id: '2026-12-12', date: '2026-12-12', assignedPages: [563, 564], pagesRevised: [563, 564, 573], ahead: { '2026-12-13': [573] } });
  const sun = log({ id: '2026-12-13', date: '2026-12-13', assignedPages: plan, pagesRevised: plan.slice(1) });

  it('the nine left are all of it: "Revised 9 pages", done', () => {
    expect(revisedAheadFor([sat, sun], '2026-12-13')).toEqual([573]);
    const item = revisionItem(sun, {}, revisedAheadFor([sat, sun], '2026-12-13'));
    expect(item.title).toBe('Revised 9 pages');
    expect(item.done).toBe(true);
    // All activity reads it so.
    const row = buildActivityItems({ logs: [sat, sun] }).find((i) => i.key === 'revision-2026-12-13');
    expect(row?.title).toBe('Revised 9 pages');
    expect(row?.done).toBe(true);
  });

  it('eight of the nine: "Revised 8 of 9 pages", not done; with no page ahead, as before', () => {
    const short = log({ ...sun, pagesRevised: plan.slice(2) });
    expect(revisionItem(short, {}, [573]).title).toBe('Revised 8 of 9 pages');
    expect(revisionItem(short, {}, [573]).done).toBe(false);
    expect(revisionItem(sun).title).toBe('Revised 9 of 10 pages');
  });
});
