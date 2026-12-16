// The congratulation names where tomorrow starts as Home does (REMIND-1, AHEAD-2): from its first page not revised ahead, and
// nowhere when all of it was revised ahead (Dec 14 2026: it named tomorrow's first page, revised ahead already).
import { planRevisionReminders } from '../plan';
import { assignedOn, pages, quranData, user as makeUser } from '../__fixtures__/reminderFixtures';
import { getSurahsForPage } from '../../quranData';
import type { RevisionLog } from '../../../types';

const settings = {
  method: 'NorthAmerica',
  highLatitude: 'recommended' as const,
  madhab: 'standard' as const,
  adjustments: { fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
};

/** Today done, and `ahead` of tomorrow's pages revised ahead in its session; the congratulations of the days in turn. */
function congratulations(
  aheadOf: (tomorrow: number[]) => number[],
): { body: string; tomorrow: number[]; ahead: number[] }[] {
  const out: { body: string; tomorrow: number[]; ahead: number[] }[] = [];
  // A week of days: the wording turns with the day, so one of them names tomorrow.
  for (let d = 20; d < 27; d++) {
    const u = makeUser({ dailyPageCapacity: 6 });
    const day = new Date(2026, 9, d);
    const next = new Date(2026, 9, d + 1);
    const key = (x: Date) => `2026-10-${String(x.getDate()).padStart(2, '0')}`;
    const today = assignedOn(u, day);
    const tomorrow = assignedOn(u, next);
    const ahead = aheadOf(tomorrow);
    const log: RevisionLog = {
      id: key(day),
      date: key(day),
      assignedPages: today,
      pagesRevised: [...today, ...ahead],
      pagesSkipped: [],
      weaknessUpdates: [],
      durationMinutes: 20,
      ...(ahead.length > 0 ? { ahead: { [key(next)]: ahead } } : {}),
    };
    const list = planRevisionReminders({
      user: u,
      name: '',
      pages,
      logs: [log],
      quranData,
      place: null,
      settings,
      now: new Date(2026, 9, d, 12, 50),
    });
    const congrat = list.find((r) => r.kind === 'congrat' && r.day === key(day));
    if (congrat) out.push({ body: congrat.body.replace(/[‑]/g, '-').replace(/[  ]/g, ' '), tomorrow, ahead });
  }
  return out;
}

const surahOf = (page: number) => getSurahsForPage(page)[0].name;

describe('[REMIND-1] [AHEAD-2] the congratulation after revising ahead', () => {
  it('names tomorrow from its first page not revised ahead', () => {
    const said = congratulations((tomorrow) => tomorrow.slice(0, 4)).filter((c) =>
      /^Tomorrow starts with /.test(c.body),
    );
    expect(said.length).toBeGreaterThan(0);
    for (const c of said) expect(c.body).toBe(`Tomorrow starts with ${surahOf(c.tomorrow[4])}. Rest well.`);
  });

  it('all of tomorrow revised ahead: it names no place to start', () => {
    const all = congratulations((tomorrow) => tomorrow);
    expect(all.length).toBeGreaterThan(0);
    expect(all.some((c) => /Tomorrow starts/.test(c.body))).toBe(false);
  });
});
