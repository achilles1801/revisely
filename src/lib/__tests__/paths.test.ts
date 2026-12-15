// Which path an account is on (BEHAVIOUR.md PATH-1): only setup's beginner answer puts one on the beginner path, and only
// while its switch is on; every other account, the ones set up before it included, is on today's. A beginner's Home lasts
// until every surah on the path is memorized, switching once for good (BEGIN-10), or as Settings' "Learn new surahs" has it
// (BEGIN-11).
import type { UserPage } from '../../types';
import { addAyahs, removeAyahs } from '../memorizedAyahs';
import { BEGINNER_SURAHS, pagesOutsidePath, pathPages, surahAyahs } from '../beginner/surahs';
import { MUSHAF_EDITION_ORDER, __resetMushafEditionForTests, __setMushafEditionForTests } from '../mushafEdition';
import {
  beginnerHomeField,
  beginnerHomeOn,
  homeSwitch,
  isBeginner,
  pathFieldForSetup,
  pathFinished,
  pathOf,
  startedOnBeginnerPath,
} from '../paths';
import { setBeginnerPathForTests } from '../release/beginnerPath';
import { storeAppBefore105 } from '../release/testing';

// Written for the store app's screens before 1.0.5: they stay tested, switched off (lib/release/testing).
beforeEach(() => storeAppBefore105(true));
afterEach(() => storeAppBefore105(false));

afterEach(() => {
  setBeginnerPathForTests(undefined);
  __resetMushafEditionForTests();
});

/** An account's 604 pages with these surahs memorized, by the ayah (MEM-1). */
function knowing(...surahs: number[]): UserPage[] {
  const blank = Array.from({ length: 604 }, (_, i) => ({
    pageNumber: i + 1,
    status: 'not_memorized' as const,
    dateMemorized: null,
    weaknessRating: 4 as const,
    lastRevisedDate: null,
    totalRevisionCount: 0,
    skipCount: 0,
  }));
  return addAyahs(blank, surahs.flatMap(surahAyahs), '2026-11-19T09:00:00.000Z').pages;
}

/** Nothing memorized; some of the path; all 38 of it (with a surah off the path besides). */
const NONE = knowing();
const SOME = knowing(1, 114, 113);
const ALL = knowing(...BEGINNER_SURAHS, 67);
/** All but An-Naba, the path's last. */
const ALL_BUT_LAST = knowing(...BEGINNER_SURAHS.filter((s) => s !== 78));

describe('[PATH-1] the path an account is on', () => {
  it('no path (every account set up before it, or with today’s answers) is today’s path, switch on or off', () => {
    for (const on of [true, false]) {
      setBeginnerPathForTests(on);
      for (const user of [null, undefined, {}, { path: undefined }, { path: null }, { beginnerHome: 'on' as const }]) {
        expect(pathOf(user, false)).toBe('middle');
        expect(startedOnBeginnerPath(user)).toBe(false);
      }
    }
  });

  it('a beginner’s account is on the beginner path only while the switch is on (Revisely Dev)', () => {
    setBeginnerPathForTests(true);
    expect(pathOf({ path: 'beginner' }, false)).toBe('beginner');
    expect(isBeginner({ path: 'beginner' }, false)).toBe(true);
    setBeginnerPathForTests(false);
    expect(pathOf({ path: 'beginner' }, false)).toBe('middle');
    expect(isBeginner({ path: 'beginner', beginnerHome: 'on' }, false)).toBe(false);
    expect(startedOnBeginnerPath({ path: 'beginner' })).toBe(false);
  });

  it('the hafiz path isn’t built: such an account gets today’s', () => {
    setBeginnerPathForTests(true);
    expect(pathOf({ path: 'hafiz' }, false)).toBe('middle');
  });

  it('under Jest the switch is off unless a test turns it on, so every other test runs today’s setup and Home', () => {
    expect(pathOf({ path: 'beginner' }, false)).toBe('middle');
  });
});

describe('[BEGIN-10] a beginner’s Home goes once every surah on the path is memorized', () => {
  beforeEach(() => setBeginnerPathForTests(true));

  it('the path is finished with all 38 (Al-Fatihah, An-Nas back to An-Naba), whatever else is memorized', () => {
    expect(BEGINNER_SURAHS).toHaveLength(38);
    expect([NONE, SOME, ALL_BUT_LAST, ALL].map((p) => pathFinished(p))).toEqual([false, false, false, true]);
  });

  it('left to the path (absent or null): a beginner’s Home until it is finished, then today’s', () => {
    for (const beginnerHome of [undefined, null]) {
      const user = { path: 'beginner' as const, beginnerHome };
      expect(beginnerHomeOn(user, false)).toBe(true);
      expect(beginnerHomeOn(user, true)).toBe(false);
      expect(pathOf(user, true)).toBe('middle');
      // Still an account that started on the path: Settings keeps its switch.
      expect(startedOnBeginnerPath(user)).toBe(true);
    }
  });

  describe('or once as much is memorized outside the path as the whole path holds', () => {
    /** How many of the path's surahs, learned in order, come before the Home goes, someone knowing these besides. */
    const goesAfter = (...also: number[]) => {
      for (let n = 0; n <= BEGINNER_SURAHS.length; n++) if (pathFinished(knowing(...also, ...BEGINNER_SURAHS.slice(0, n)))) return n;
      return null;
    };

    it('the path’s own amount is computed: Al-Fatihah’s page and Juz 30’s 23', () => {
      expect(pathPages()).toBe(24);
      expect(pagesOutsidePath(ALL_BUT_LAST)).toBe(0);
      expect(pagesOutsidePath(ALL)).toBeCloseTo(2.39, 2); // Al-Mulk, by its share (MEM-2)
    });

    // As a total these three would have gone after 31 (Ya-Sin and Al-Mulk), 27 (Al-Kahf) and 12 (all three) of the 38.
    it.each([
      ['Al-Mulk', [67], 2.39],
      ['Ya-Sin and Al-Mulk', [36, 67], 8.17],
      ['Al-Kahf', [18], 11.3],
      ['Al-Kahf, Ya-Sin and Al-Mulk', [18, 36, 67], 19.47],
    ])('a few known surahs stay to the last of the 38: %s', (_name, also, pages) => {
      expect(pagesOutsidePath(knowing(...also))).toBeCloseTo(pages, 2);
      expect(goesAfter(...also)).toBe(38);
    });

    it('Al-Baqarah (48 pages) goes at once', () => {
      expect(pagesOutsidePath(knowing(2))).toBeCloseTo(48, 2);
      expect(goesAfter(2)).toBe(0);
    });

    it('a surah on the path never trips it, until it is the last', () => {
      // One page short of the amount outside it: every one of the path's surahs, in order, changes nothing.
      const short = knowing(2).map((p) => (p.pageNumber <= 24 ? p : { ...p, status: 'not_memorized' as const, verses: null }));
      expect(pagesOutsidePath(short)).toBe(23);
      for (let n = 0; n < 38; n++) {
        const pages = addAyahs(short, BEGINNER_SURAHS.slice(0, n).flatMap(surahAyahs), '2026-11-19T09:00:00.000Z').pages;
        expect([n, pagesOutsidePath(pages), pathFinished(pages)]).toEqual([n, 23, false]);
      }
    });

    it('at exactly the amount it goes, by the ayah too', () => {
      const pages = knowing(2).map((p) => (p.pageNumber <= 25 ? p : { ...p, status: 'not_memorized' as const, verses: null }));
      expect(pagesOutsidePath(pages)).toBe(24);
      expect(pathFinished(pages)).toBe(true);
      // One ayah of it less is less.
      expect(pathFinished(removeAyahs(pages, [2003]).pages)).toBe(false);
    });

    it('in either mushaf', () => {
      for (const id of MUSHAF_EDITION_ORDER) {
        __setMushafEditionForTests(id);
        expect([id, pathPages()]).toEqual([id, 24]);
        expect([id, goesAfter(18, 36, 67), goesAfter(2)]).toEqual([id, 38, 0]);
      }
    });
  });

  it('switched, it stays today’s whatever is memorized after', () => {
    for (const finished of [true, false]) expect(beginnerHomeOn({ path: 'beginner', beginnerHome: 'switched' }, finished)).toBe(false);
  });

  describe('the change that finishes the path, or unmemorizes some of it after, keeps the switch', () => {
    const left = { path: 'beginner' as const };

    it('finishing it, by the last ayah of the last surah', () => {
      const short = removeAyahs(ALL, [78040]).pages;
      expect(homeSwitch(left, SOME, short)).toBeNull();
      expect(homeSwitch(left, short, ALL)).toEqual({ beginnerHome: 'switched' });
    });

    it('unmemorizing some of it when it was finished and never kept (setup, another phone)', () => {
      expect(homeSwitch(left, ALL, ALL_BUT_LAST)).toEqual({ beginnerHome: 'switched' });
      expect(homeSwitch({ ...left, beginnerHome: null }, ALL, NONE)).toEqual({ beginnerHome: 'switched' });
    });

    it('anything less writes nothing', () => {
      expect(homeSwitch(left, NONE, SOME)).toBeNull();
      expect(homeSwitch(left, SOME, ALL_BUT_LAST)).toBeNull();
      expect(homeSwitch(left, ALL_BUT_LAST, NONE)).toBeNull();
    });

    it('never over what they chose in Settings, or a switch already kept', () => {
      for (const beginnerHome of ['on', 'off', 'switched'] as const) {
        expect(homeSwitch({ ...left, beginnerHome }, ALL_BUT_LAST, ALL)).toBeNull();
        expect(homeSwitch({ ...left, beginnerHome }, ALL, ALL_BUT_LAST)).toBeNull();
      }
    });

    it('never for an account on today’s path, or with the path’s switch off (the store app)', () => {
      for (const user of [null, {}, { path: null }, { path: 'hafiz' as const }]) expect(homeSwitch(user, ALL_BUT_LAST, ALL)).toBeNull();
      setBeginnerPathForTests(false);
      expect(homeSwitch(left, ALL_BUT_LAST, ALL)).toBeNull();
    });
  });
});

describe('[BEGIN-11] Learn new surahs turns a beginner’s Home off or back on', () => {
  beforeEach(() => setBeginnerPathForTests(true));

  it('off is today’s Home whatever is memorized; on is a beginner’s, the path finished too', () => {
    for (const finished of [true, false]) {
      expect(beginnerHomeOn({ path: 'beginner', beginnerHome: 'off' }, finished)).toBe(false);
      expect(beginnerHomeOn({ path: 'beginner', beginnerHome: 'on' }, finished)).toBe(true);
    }
  });

  it('never for an account on today’s path, whatever its document holds', () => {
    expect(beginnerHomeOn({ beginnerHome: 'on' }, false)).toBe(false);
    expect(beginnerHomeOn({ path: null, beginnerHome: 'on' }, false)).toBe(false);
  });

  it('before it switched by itself: off, then on leaves it to the path again, so it still switches once', () => {
    expect(beginnerHomeField(false, {}, false)).toEqual({ beginnerHome: 'off' });
    expect(beginnerHomeField(true, { beginnerHome: 'off' }, false)).toEqual({ beginnerHome: null });
    const turnedOn = { path: 'beginner' as const, ...beginnerHomeField(true, { beginnerHome: 'off' }, false) };
    expect([beginnerHomeOn(turnedOn, false), beginnerHomeOn(turnedOn, true)]).toEqual([true, false]);
  });

  it('turned on with the path finished it stays on: their own choice wins', () => {
    for (const beginnerHome of [undefined, null, 'off', 'switched'] as const) {
      expect(beginnerHomeField(true, { beginnerHome }, true)).toEqual({ beginnerHome: 'on' });
    }
    expect(beginnerHomeOn({ path: 'beginner', beginnerHome: 'on' }, true)).toBe(true);
  });

  it('turned on after it switched it stays on though a surah was unmemorized meanwhile, and again after being turned off', () => {
    expect(beginnerHomeField(true, { beginnerHome: 'switched' }, false)).toEqual({ beginnerHome: 'on' });
    // Off again keeps that it has switched, so on again never goes back to the path.
    expect(beginnerHomeField(false, { beginnerHome: 'on' }, false)).toEqual({ beginnerHome: 'switched' });
    expect(beginnerHomeField(false, { beginnerHome: 'on' }, true)).toEqual({ beginnerHome: 'switched' });
  });
});

describe('[PATH-1] what setup’s last question writes', () => {
  it('the beginner’s path when chosen', () => {
    expect(pathFieldForSetup('beginner', null)).toEqual({ path: 'beginner' });
    expect(pathFieldForSetup('beginner', { path: 'beginner' })).toEqual({ path: 'beginner' });
  });

  it('nothing for an account that never had a path: its document is written as before', () => {
    expect(pathFieldForSetup(undefined, null)).toEqual({});
    expect(pathFieldForSetup(undefined, {})).toEqual({});
    expect(pathFieldForSetup(undefined, { path: null })).toEqual({});
  });

  it('null for a beginner setting up again with today’s answers, which takes them off it', () => {
    expect(pathFieldForSetup(undefined, { path: 'beginner' })).toEqual({ path: null });
  });

  it('[BEGIN-11] a Home turned on or off before is given back to the path: a new setup starts afresh', () => {
    expect(pathFieldForSetup('beginner', { path: 'beginner', beginnerHome: 'off' })).toEqual({ path: 'beginner', beginnerHome: null });
    expect(pathFieldForSetup(undefined, { path: 'beginner', beginnerHome: 'switched' })).toEqual({ path: null, beginnerHome: null });
    expect(pathFieldForSetup('beginner', { path: 'beginner', beginnerHome: null })).toEqual({ path: 'beginner' });
  });
});
