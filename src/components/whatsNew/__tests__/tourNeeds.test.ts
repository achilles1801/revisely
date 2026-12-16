// The tour (What's new 1.0.6): each slide shows only where its feature is open (the orchestrator's pick, Nov 26 2026: "a
// slide whose feature isn't released drops out by itself"). Revisely Dev has every one; the store app, none yet.

jest.mock('../../../lib/recite/micSource', () => ({ isMicStreamAvailable: () => true }));
let mockDev = true;
jest.mock('../../../lib/variant', () => ({ ...jest.requireActual('../../../lib/variant'), isDevVariant: () => mockDev }));

import { NEXT_RELEASE, cardsFor } from '../../../lib/help/whatsNew';
import { needOpen } from '../needs';
import { setActivityOneTabForTests } from '../../../lib/release/activityOneTab';
import { setHomeV3ForTests } from '../../../lib/release/homeV3';
import { setMemorizingForTests } from '../../../lib/release/memorizing';

const tester = { previewTester: true };

afterEach(() => {
  mockDev = true;
  setActivityOneTabForTests(undefined);
  setHomeV3ForTests(undefined);
  setMemorizingForTests(undefined);
});

describe("the tour's slides and their features", () => {
  it('Revisely Dev, Revo on for testers: every card and row', () => {
    // Under Jest the Activity, Home and memorizing switches read their release line; in the Dev app they are on.
    setActivityOneTabForTests(true);
    setHomeV3ForTests(true);
    setMemorizingForTests(true);
    const shown = cardsFor(NEXT_RELEASE!, (n) => needOpen(n, tester, 'testers'));
    expect(shown.map((c) => c.id)).toEqual(NEXT_RELEASE!.cards.map((c) => c.id));
    // No Gaps on the one Activity tab (ACT-60): its row drops out.
    expect(shown.find((c) => c.id === 'more')?.rows?.map((r) => r.id)).toEqual(['premium', 'kahf', 'athan']);
  });

  it('[REVO-48] answers from the tafsir switched off: the two slides about them drop out, Revo’s other one stays', () => {
    const ids = (tafsirOn: boolean) => cardsFor(NEXT_RELEASE!, (n) => needOpen(n, tester, 'testers', tafsirOn)).map((c) => c.id);
    expect(ids(true).filter((id) => !ids(false).includes(id))).toEqual(['ask', 'books']);
    expect(ids(false)).toContain('schedule');
  });

  it('the store app from 1.0.5: every slide, as Revisely Dev (Majd, Dec 15 2026)', () => {
    mockDev = false;
    const shown = cardsFor(NEXT_RELEASE!, (n) => needOpen(n, { previewTester: false }, 'everyone'));
    expect(shown.map((c) => c.id)).toEqual(['recite', 'marks', 'again', 'ask', 'books', 'schedule', 'spot', 'activity', 'home', 'memorizing', 'badges', 'more', 'ramadan']);
    // The athan: iPhone (the tests run as iOS). No Gaps: the store app's Activity is the one tab, which has none (ACT-60).
    expect(shown.find((c) => c.id === 'more')?.rows?.map((r) => r.id)).toEqual(['premium', 'kahf', 'athan']);
  });

  it('Revo not open to the account: the three Revo slides drop out, the rest stay', () => {
    setActivityOneTabForTests(true);
    setHomeV3ForTests(true);
    const shown = cardsFor(NEXT_RELEASE!, (n) => needOpen(n, { previewTester: false }, 'testers')).map((c) => c.id);
    expect(shown).not.toContain('ask');
    expect(shown).not.toContain('books');
    expect(shown).not.toContain('schedule');
    expect(shown).toContain('ramadan');
  });
});
