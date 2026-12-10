// What a Recite pack turns on (recitePack/about.ts; Majd, Dec 10 2026: "i don't know what model im using in dev ... if the fixes
// are in or not"): worked out from the pack's own config.json, checked when read back, and handed to the phone with the pack.
import { aboutOf, parseAbout } from '../recitePack/about';
import { handleRecitePack, parseConfig } from '../recitePack/handler';

// config.json's switches as Revisely Dev's packs carry them (golden/pack-dev025, -dev026, -dev026-la)
const dev025 = {
  env: { RECITE_SMALL_CHECK: '1', RECITE_HOLD_HEARD: '1', RECITE_HEARD_REPLACED: '1', RECITE_UNCLEAR_VOWELS: '1' },
  constants: { live: { FIND_AGAIN: true }, engine: {} },
};
const dev026 = {
  env: { ...dev025.env, RECITE_SEEK_FRAME: '1', RECITE_QALQ_BAR: '2.0' },
  constants: { live: { FIND_AGAIN: true, FIND_TAIL: true, SEEK_FRAME: true }, engine: { QALQ_BAR: 2.0 } },
};
const dev026la = {
  env: { ...dev026.env, RECITE_LOOKALIKE_LIVE: '1' },
  constants: { live: { ...dev026.constants.live, LOOKALIKE_LIVE: true }, engine: { QALQ_BAR: 2.0 } },
};
const dev027 = {
  env: { ...dev026la.env, RECITE_MADD_PAUSE: '1', RECITE_LA_STAY: '20' },
  constants: { live: { ...dev026la.constants.live, LA_STAY: 20.0, LA_STAY_WORDS: 16 }, engine: { QALQ_BAR: 2.0, MADD_PAUSE: true } },
};
const on = (a: ReturnType<typeof aboutOf>) => a.features.filter((f) => f.on).map((f) => f.key);

describe('aboutOf', () => {
  it('names what each Dev pack turns on, from its own config', () => {
    expect(on(aboutOf(dev025, { version: 'pack-dev025' }, '2026-12-08'))).toEqual(['smallCheck', 'heardReplaced', 'findAgain', 'notClearVowels']);
    expect(on(aboutOf(dev026, { version: 'pack-dev026' }, '2026-12-09'))).toEqual([
      'smallCheck', 'heardReplaced', 'findAgain', 'notClearVowels', 'qalqBar', 'findTail', 'seekFrame',
    ]);
    const la = aboutOf(dev026la, { version: 'pack-dev026-la' }, '2026-12-10');
    expect(on(la)).toContain('lookalike');
    expect(la).toMatchObject({ name: 'pack-dev026-la', made: '2026-12-10' });
    expect(la.features.find((f) => f.key === 'qalqBar')).toMatchObject({ on: true, since: '0.2.6', added: '2026-12-09', value: 2.0 });
    expect(la.features.find((f) => f.key === 'latch')).toMatchObject({ on: false, since: '0.2.7' });
    // Live marks UI's rules for the words: plain, under 60 characters, sentence case, no full stop
    for (const f of la.features) expect(f.text).toMatch(/^[A-Z][^.]{0,58}[^.]$/);
    expect(on(la)).not.toContain('maddPause');
    expect(on(la)).not.toContain('lookalikeStay');
  });

  it('names 0.2.7 Dev pack’s madd pause and look-alike stay, with the latch still off', () => {
    const p = aboutOf(dev027, { version: 'pack-dev027' }, '2026-12-10');
    expect(on(p)).toEqual([
      'smallCheck', 'heardReplaced', 'findAgain', 'notClearVowels', 'qalqBar', 'findTail', 'seekFrame', 'lookalike', 'maddPause', 'lookalikeStay',
    ]);
    expect(p.features.find((f) => f.key === 'maddPause')).toMatchObject({ on: true, since: '0.2.7', added: '2026-12-10' });
    expect(p.features.find((f) => f.key === 'latch')).toMatchObject({ on: false });
    expect(parseAbout(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });

  it('refuses a pack it can’t name or a day that isn’t one', () => {
    expect(() => aboutOf(dev026, {}, '2026-12-09')).toThrow();
    expect(() => aboutOf(dev026, { version: 'pack-dev026' }, 'Dec 9')).toThrow();
  });
});

describe('parseAbout', () => {
  const about = aboutOf(dev026la, { version: 'pack-dev026-la' }, '2026-12-10');
  it('reads back what aboutOf made', () => {
    expect(parseAbout(JSON.parse(JSON.stringify(about)))).toEqual(about);
  });
  it('drops a malformed one (the pack stays good without it)', () => {
    expect(parseAbout(undefined)).toBeNull();
    expect(parseAbout({ ...about, made: 'today' })).toBeNull();
    const f = about.features[0];
    expect(parseAbout({ ...about, features: [{ ...f, key: 'x y' }] })).toBeNull();
    expect(parseAbout({ ...about, features: [{ ...f, value: 'high' }] })).toBeNull();
    expect(parseAbout({ ...about, features: [{ ...f, text: 'Ends with a full stop.' }] })).toBeNull();
    expect(parseAbout({ ...about, features: [{ ...f, added: 'Dec 9' }] })).toBeNull();
  });
});
