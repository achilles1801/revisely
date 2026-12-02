// Revo in Revisely Dev as a domain expert (REVO-50): the places its answers name get cards, Activity's own pages
// and the memorizing goal among them, and a second place named gets a card of its own; the store app's answers get
// neither. The answers are generated: any of the app's paths, in any order, with or without the model's own card.
import fc from 'fast-check';
import { parseReply } from '../../../functions/src/revo/reply';
import { REVO_DEV_SCREENS, REVO_SCREENS, type RevoAction } from '../../../functions/src/revo/types';

/** A path as the guide and the Dev reference write it, and the place it is. */
const PATHS: { words: string; place: string }[] = [
  { words: 'Settings → Revision → Schedule', place: 'settings:revision' },
  { words: 'Edit schedule', place: 'planEditor' },
  { words: 'Activity → Memorization → ⋯ → Goal', place: 'memorizingGoal' },
  { words: 'Activity → Memorization', place: 'memorization' },
  { words: 'Activity → Coverage', place: 'coverage' },
  { words: 'Activity → Pace', place: 'pace' },
  { words: 'Activity → Consistency', place: 'consistency' },
  { words: 'Jump to…', place: 'jumpTo' },
  { words: 'Settings → Appearance', place: 'settings:appearance' },
];
// Two names for one place are one card.
const SAME: Record<string, string> = { 'settings:revision': 'planEditor', memorizingGoal: 'memorization', insights: 'activity' };
const family = (place: string) => SAME[place] ?? place;
const placeOf = (a: RevoAction) => (a.kind !== 'openScreen' ? a.kind : a.screen === 'settings' ? `settings:${a.section ?? ''}` : a.screen);
const DEV = new Set<string>(REVO_DEV_SCREENS);

const answer = fc.record({
  paths: fc.uniqueArray(fc.integer({ min: 0, max: PATHS.length - 1 }), { minLength: 1, maxLength: 3 }),
  // The model's own card: none, Activity, or the first place's screen.
  own: fc.constantFrom('none', 'activity', 'first'),
});

function reply(paths: number[], own: string): string {
  const text = paths.map((i) => `You can find it in ${PATHS[i].words}.`).join(' ');
  const first = PATHS[paths[0]].place;
  const screen = own === 'activity' ? 'activity' : first.startsWith('settings:') ? 'settings' : first;
  const action =
    own === 'none' ? null : { kind: 'openScreen', title: 'Open it', detail: '', screen, ...(first.startsWith('settings:') && own === 'first' ? { section: first.slice(9) } : {}) };
  return JSON.stringify({ text, chart: null, textAfter: null, action, remember: [], title: 'Where', chips: [] });
}

describe('Revo’s cards in Revisely Dev (REVO-50)', () => {
  it('[REVO-50] every card is a place the answer names; a second place named gets a second card, never the same place twice', () => {
    fc.assert(
      fc.property(answer, ({ paths, own }) => {
        const out = parseReply(reply(paths, own), new Set(), { firstTurn: true, dev: true });
        const named = paths.map((i) => PATHS[i].place);
        const families = new Set(named.map(family));
        expect(out?.action).toBeDefined();
        const first = placeOf(out!.action!);
        // Activity's card goes to the page the answer names; a card is one of the places named, or Activity itself
        // when the answer names none of Activity's pages.
        if (own === 'activity' && named.some((p) => DEV.has(p) && p !== 'memorizingGoal')) expect(DEV.has(first)).toBe(true);
        if (first !== 'activity') expect(named.map(family)).toContain(family(first));
        if (out!.also) {
          const second = placeOf(out!.also);
          expect(family(second)).not.toBe(family(first));
          expect(named.map(family)).toContain(family(second));
        } else {
          // No second card: every place named is the first card's place (Activity, when it was the model's own card).
          expect([...families].every((f) => f === family(first)) || first === 'activity').toBe(true);
        }
      }),
      { numRuns: 300 },
    );
  });

  it('[REVO-50] the store app’s answers never open Revisely Dev’s places and never get a second card', () => {
    fc.assert(
      fc.property(answer, ({ paths, own }) => {
        const out = parseReply(reply(paths, own), new Set(), { firstTurn: true });
        expect(out?.also).toBeUndefined();
        if (out?.action?.kind === 'openScreen') expect((REVO_SCREENS as readonly string[]).includes(out.action.screen)).toBe(true);
      }),
      { numRuns: 300 },
    );
  });
});
