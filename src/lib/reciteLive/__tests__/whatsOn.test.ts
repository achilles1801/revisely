import { allOn, APP_FIXES, packDate, packFeatures, runningCard, runningLine, runningLineShown, setRunningLineForTests, whatsOn } from '../whatsOn';
import type { EngineInfo } from '../where';

const info = (more: Record<string, unknown> = {}): EngineInfo => ({ version: 'recite-core 0.2.6', pack: 'v9em-ae09de003e5e', ...more }) as EngineInfo;
const on = (over: Partial<Parameters<typeof whatsOn>[0]> = {}) =>
  whatsOn({ on: 'phone', info: info(), switches: {}, update: '84d33fd0', updateAt: new Date(2026, 11, 10, 2, 15), ...over });

describe('[RECITE-52] what’s running, in plain words', () => {
  afterEach(() => setRunningLineForTests(undefined));

  it('the take’s first line: where it runs and how many fixes are on, in the place of “Listening…”', () => {
    const n = APP_FIXES.length;
    expect(runningLine(on())).toBe(`Listening on the phone · ${n} fixes on`);
    expect(runningLine(on({ on: 'server', info: null }))).toBe(`Listening on the server · ${n} fixes on`);
    expect(runningLine(on({ on: null, info: null }))).toBe(`Listening · ${n} fixes on`);
    // The Testing switches on count too, by their Settings names.
    expect(runningLine(on({ switches: { wordAtPlace: true, summaryPage: true, mistakesFirst: false } }))).toBe(`Listening on the phone · ${n + 2} fixes on`);
  });

  it('the card: the engine (and its pack’s day when the pack says), the update, then each fix with its day', () => {
    const card = runningCard(on({ info: info({ pack_date: '2026-12-09' }), switches: { wordAtPlace: true } })).split('\n');
    expect(card[0]).toBe(`On the phone · engine 0.2.6 · pack of ${'Dec 9'}`);
    expect(card[1]).toBe('App update 84d33fd0');
    expect(card).toContain(`· Your place goes back with you on a hidden page (${'Dec 10'})`);
    expect(card[card.length - 1]).toBe('· Show each word as you reach it');
    expect(runningCard(on({ update: null, on: 'server', info: null })).split('\n').slice(0, 2)).toEqual(['On the server', 'App update: the build’s own']);
  });

  it('the pack’s own list: plain words, at most 12, anything malformed left out', () => {
    expect(packFeatures(info({ features: [{ text: 'Follows you when you go back', since: '2026-12-09' }, { text: '  Qalqalah cut-off  ' }, { text: 7 }, null, { text: '' }, { text: 'x', since: 'Dec 9' }] }))).toEqual([
      { text: 'Follows you when you go back', since: '2026-12-09' },
      { text: 'Qalqalah cut-off' },
      { text: 'x' },
    ]);
    expect(packFeatures(info({ features: Array.from({ length: 20 }, (_, i) => ({ text: `f${i}` })) }))).toHaveLength(12);
    expect(packFeatures(info())).toEqual([]);
    expect(packFeatures(null)).toEqual([]);
    expect(packDate(info({ pack_date: '2026-12-09' }))).toBe('2026-12-09');
    expect(packDate(info({ pack_date: 'yesterday' }))).toBeNull();
  });

  it('the app’s, then the pack’s, then the switches; no internal names', () => {
    const w = on({ info: info({ features: [{ text: 'Qalqalah cut-off' }] }), switches: { stopCheck: true } });
    const all = allOn(w).map((i) => i.text);
    expect(all.slice(0, APP_FIXES.length)).toEqual(w.fixes.map((f) => f.text));
    expect(all[APP_FIXES.length]).toBe('Qalqalah cut-off');
    expect(all[all.length - 1]).toBe('Check again at Stop');
    for (const text of all) expect(text).not.toMatch(/RECITE|ONDEV|_[A-Z]/);
    expect(w.engine).toBe('0.2.6');
  });

  it('shown in Revisely Dev, never in the store app; under Jest only when a test asks', () => {
    expect(runningLineShown(true)).toBe(false);
    setRunningLineForTests(true);
    expect(runningLineShown(true)).toBe(true);
    expect(runningLineShown(false)).toBe(false);
  });
});
