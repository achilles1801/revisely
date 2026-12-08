// Full cycles (BEHAVIOUR.md ACT-71; Consistency's "Full cycles" until Dec 7 2026, ACT-43): for any days revised, the cycles
// follow one another day after day, each finished one having revised every page it needed, and Coverage's line always says one.
import fc from 'fast-check';
import { cycleLine, fullCycles } from '../../../src/lib/fullCycles';
import { daysBetween, shiftDay } from '../../../src/lib/dayKeys';
import { runs } from './fixtures';

const TODAY = '2026-11-27';

describe('[ACT-71] full cycles', () => {
  const pagesArb = fc.integer({ min: 1, max: 40 });
  it('follow one another day after day; a finished one revised every page it needed; the one under way ends today', () => {
    fc.assert(
      fc.property(
        pagesArb,
        fc.array(fc.record({ ago: fc.integer({ min: 0, max: 200 }), pages: fc.array(fc.integer({ min: 1, max: 40 }), { maxLength: 12 }) }), { maxLength: 120 }),
        fc.integer({ min: 1, max: 40 }),
        (count, raw, planDays) => {
          const memorized = new Set(Array.from({ length: count }, (_, i) => i + 1));
          const revised = raw.map((r) => ({ day: shiftDay(TODAY, -r.ago), pages: r.pages }));
          const cycles = fullCycles({ revised, memorized, today: TODAY });
          if (revised.length === 0) return cycles.length === 0;
          for (let i = 0; i < cycles.length; i++) {
            const c = cycles[i];
            if (c.days !== daysBetween(c.from, c.to ?? TODAY) + 1) return false;
            if (i > 0 && c.from !== shiftDay(cycles[i - 1].to!, 1)) return false;
            if (c.to != null) {
              if (c.covered !== c.of) return false;
              // Every page it needed was revised between its first and last day.
              const seen = new Set(revised.filter((r) => r.day >= c.from && r.day <= c.to!).flatMap((r) => r.pages));
              for (const p of memorized) if (!seen.has(p)) return false;
            } else if (i !== cycles.length - 1 || c.covered > c.of) return false;
          }
          // Coverage's line says the one under way or the last, never nothing once something is revised.
          return cycleLine(cycles, planDays) != null;
        },
      ),
      { numRuns: runs(300) },
    );
  });

  it('a page memorized after a cycle began is not needed until the next', () => {
    const memorized = new Set([1, 2, 3]);
    const since = new Map([[3, '2026-11-20']]);
    const revised = [
      { day: '2026-11-18', pages: [1] },
      { day: '2026-11-19', pages: [2] },
      { day: '2026-11-21', pages: [1, 2] },
      { day: '2026-11-22', pages: [3] },
    ];
    expect(fullCycles({ revised, memorized, since, today: TODAY })).toEqual([
      { from: '2026-11-18', to: '2026-11-19', days: 2, covered: 2, of: 2 },
      { from: '2026-11-20', to: '2026-11-22', days: 3, covered: 3, of: 3 },
      { from: '2026-11-23', to: null, days: 5, covered: 0, of: 3 },
    ]);
  });
});
