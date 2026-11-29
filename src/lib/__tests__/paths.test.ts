// Which path an account is on (BEHAVIOUR.md PATH-1): only setup's beginner answer puts one on the beginner path, and only
// while its switch is on; every other account, the ones set up before it included, is on today's. A beginner's Home lasts
// until every surah on the path is memorized (BEGIN-10), or as Settings' "Learn new surahs" has it (BEGIN-11).
import { BEGINNER_SURAHS } from '../beginner/surahs';
import {
  beginnerHomeField,
  beginnerHomeOn,
  beginnerPathDone,
  isBeginner,
  pathFieldForSetup,
  pathOf,
  startedOnBeginnerPath,
} from '../paths';
import { setBeginnerPathForTests } from '../release/beginnerPath';

afterEach(() => setBeginnerPathForTests(undefined));

/** Nothing memorized; some of the path; all 38 of it (with a surah off the path besides). */
const NONE: ReadonlySet<number> = new Set();
const SOME: ReadonlySet<number> = new Set([1, 114, 113]);
const ALL: ReadonlySet<number> = new Set([...BEGINNER_SURAHS, 67]);
/** All but An-Naba, the path's last. */
const ALL_BUT_LAST: ReadonlySet<number> = new Set(BEGINNER_SURAHS.filter((s) => s !== 78));

describe('[PATH-1] the path an account is on', () => {
  it('no path (every account set up before it, or with today’s answers) is today’s path, switch on or off', () => {
    for (const on of [true, false]) {
      setBeginnerPathForTests(on);
      for (const user of [null, undefined, {}, { path: undefined }, { path: null }, { beginnerHome: true }]) {
        expect(pathOf(user, NONE)).toBe('middle');
        expect(startedOnBeginnerPath(user)).toBe(false);
      }
    }
  });

  it('a beginner’s account is on the beginner path only while the switch is on (Revisely Dev)', () => {
    setBeginnerPathForTests(true);
    expect(pathOf({ path: 'beginner' }, NONE)).toBe('beginner');
    expect(isBeginner({ path: 'beginner' }, SOME)).toBe(true);
    setBeginnerPathForTests(false);
    expect(pathOf({ path: 'beginner' }, NONE)).toBe('middle');
    expect(isBeginner({ path: 'beginner', beginnerHome: true }, SOME)).toBe(false);
    expect(startedOnBeginnerPath({ path: 'beginner' })).toBe(false);
  });

  it('the hafiz path isn’t built: such an account gets today’s', () => {
    setBeginnerPathForTests(true);
    expect(pathOf({ path: 'hafiz' }, NONE)).toBe('middle');
  });

  it('under Jest the switch is off unless a test turns it on, so every other test runs today’s setup and Home', () => {
    expect(pathOf({ path: 'beginner' }, NONE)).toBe('middle');
  });
});

describe('[BEGIN-10] a beginner’s Home goes once every surah on the path is memorized', () => {
  beforeEach(() => setBeginnerPathForTests(true));

  it('the path is done with all 38 (Al-Fatihah, An-Nas back to An-Naba), whatever else is memorized', () => {
    expect(BEGINNER_SURAHS).toHaveLength(38);
    expect([NONE, SOME, ALL_BUT_LAST, ALL].map(beginnerPathDone)).toEqual([false, false, false, true]);
  });

  it('left to the path (absent or null): a beginner’s Home until the last, then today’s', () => {
    for (const beginnerHome of [undefined, null]) {
      const user = { path: 'beginner' as const, beginnerHome };
      expect([NONE, SOME, ALL_BUT_LAST].map((k) => beginnerHomeOn(user, k))).toEqual([true, true, true]);
      expect(beginnerHomeOn(user, ALL)).toBe(false);
      expect(pathOf(user, ALL)).toBe('middle');
      // Still an account that started on the path: Settings keeps its switch.
      expect(startedOnBeginnerPath(user)).toBe(true);
    }
  });
});

describe('[BEGIN-11] Learn new surahs turns a beginner’s Home off or back on', () => {
  beforeEach(() => setBeginnerPathForTests(true));

  it('off is today’s Home whatever is memorized; on is a beginner’s, the path done too', () => {
    for (const known of [NONE, SOME, ALL]) {
      expect(beginnerHomeOn({ path: 'beginner', beginnerHome: false }, known)).toBe(false);
      expect(beginnerHomeOn({ path: 'beginner', beginnerHome: true }, known)).toBe(true);
    }
  });

  it('never for an account on today’s path, whatever its document holds', () => {
    expect(beginnerHomeOn({ beginnerHome: true }, NONE)).toBe(false);
    expect(beginnerHomeOn({ path: null, beginnerHome: true }, SOME)).toBe(false);
  });

  it('writes off as false; on as null mid-path (it still goes by itself at the last surah), true once the path is done', () => {
    expect(beginnerHomeField(false, SOME)).toEqual({ beginnerHome: false });
    expect(beginnerHomeField(false, ALL)).toEqual({ beginnerHome: false });
    expect(beginnerHomeField(true, NONE)).toEqual({ beginnerHome: null });
    expect(beginnerHomeField(true, ALL_BUT_LAST)).toEqual({ beginnerHome: null });
    expect(beginnerHomeField(true, ALL)).toEqual({ beginnerHome: true });
    // What it wrote is what Home then shows.
    const turnedOn = { path: 'beginner' as const, ...beginnerHomeField(true, ALL_BUT_LAST) };
    expect([beginnerHomeOn(turnedOn, ALL_BUT_LAST), beginnerHomeOn(turnedOn, ALL)]).toEqual([true, false]);
    expect(beginnerHomeOn({ path: 'beginner', ...beginnerHomeField(true, ALL) }, ALL)).toBe(true);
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
    expect(pathFieldForSetup('beginner', { path: 'beginner', beginnerHome: false })).toEqual({ path: 'beginner', beginnerHome: null });
    expect(pathFieldForSetup(undefined, { path: 'beginner', beginnerHome: true })).toEqual({ path: null, beginnerHome: null });
    expect(pathFieldForSetup('beginner', { path: 'beginner', beginnerHome: null })).toEqual({ path: 'beginner' });
  });
});
