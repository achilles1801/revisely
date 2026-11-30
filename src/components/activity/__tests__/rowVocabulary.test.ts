// The tests that measure Activity's rows (BEHAVIOUR.md ACT-37) know every word a row can write, in English and Arabic: no seed of
// theirs can draw one they have no width for («الأجزاء» did, Nov 30 2026, and any PR's CI could stop on it). Listed from the rows'
// own strings (jest/rowVocabulary), not sampled. And they are the tests' alone: the app measures on the phone.
import { readdirSync, readFileSync } from 'fs';
import { join, relative } from 'path';
import { arabicPieces } from '../../../../jest/arabicWidth';
import { arabicRowPieces, englishRowCharacters, joiningTemplates, ROW_SOURCES, ROW_STRINGS } from '../../../../jest/rowVocabulary';
import { weakLines } from '../../../lib/activityRowValues';
import { everyRowCase, longestRowCases } from '../../../lib/e2e/activityRowCases';
import { describePassage, pageSurahName } from '../../../lib/passages';
import { i18n } from '../../../i18n';

const ROOT = join(__dirname, '../../../..');
const ARABIC: Record<string, Record<string, number>> = require('../../../../jest/sfArabic.json');
const ENGLISH: Record<string, Record<string, number>> = require('../../../../jest/sfAdvances.json');
const under = (key: string) => ROW_STRINGS.some((ns) => key === ns || key.startsWith(`${ns}.`));

/** Every row as written: the listed cases, and every run of weak pages up to 40 (as the property draws) and the longest. */
function everythingWritten(): string[] {
  const out: string[] = [];
  for (const c of [...everyRowCase(), ...longestRowCases()]) out.push(c.name, c.figure ?? '', c.unit ?? '', ...c.lines);
  for (let from = 1; from <= 604; from++)
    for (const length of [...Array.from({ length: 40 }, (_, i) => i + 1), 60, 100, 200, 604]) {
      if (from + length > 605) break;
      const pages = Array.from({ length }, (_, i) => from + i);
      out.push(...weakLines(describePassage(pages), pageSurahName(from)));
    }
  return out;
}

afterEach(() => i18n.changeLanguage('en'));

describe('[ACT-37] every word an Activity row can write is measured', () => {
  it('the rows’ code names no string outside the ones listed', () => {
    for (const file of ROW_SOURCES) {
      const code = readFileSync(join(ROOT, file), 'utf8');
      const keys = [...code.matchAll(/['"`]((?:[a-z][A-Za-z0-9]*\.)+[A-Za-z0-9_$]*)/g)]
        .map((m) => m[1])
        .filter((k) => /^(activity|common|home|insights|lib|memorization|ramadan|recite|reciteInsights|reciteLive|reader|settings|verse)\./.test(k))
        // Where the range is kept on the phone, not a string.
        .filter((k) => k !== 'activity.insightsRange');
      expect({ file, outside: [...new Set(keys)].filter((k) => !under(k)) }).toEqual({ file, outside: [] });
    }
  });

  it.each(['en', 'ar'])('%s: no row asks for a string outside the ones listed, whatever it shows', async (language) => {
    await i18n.changeLanguage(language);
    const asked = new Set<string>();
    const real = i18n.t.bind(i18n) as unknown as (...a: unknown[]) => string;
    const spy = jest.spyOn(i18n, 't').mockImplementation(((key: unknown, ...rest: unknown[]) => {
      asked.add(String(key));
      return real(key, ...rest);
    }) as never);
    everythingWritten();
    spy.mockRestore();
    expect(asked.size).toBeGreaterThan(90);
    expect([...asked].filter((k) => !under(k))).toEqual([]);
  });

  it('Arabic: every piece of every string, surah, month, hour and number, in each of a row’s styles', async () => {
    await i18n.changeLanguage('ar');
    const pieces = arabicRowPieces();
    expect(pieces.size).toBeGreaterThan(500);
    // The word that stopped CI, and it after «و».
    expect(pieces.has('الأجزاء')).toBe(true);
    expect(pieces.has('والأجزاء')).toBe(true);
    for (const style of Object.keys(ARABIC)) expect({ style, unmeasured: [...pieces].filter((p) => ARABIC[style][p] === undefined) }).toEqual({ style, unmeasured: [] });
  });

  it('Arabic: whatever the rows write is in that list, every run of weak pages included', async () => {
    await i18n.changeLanguage('ar');
    const pieces = arabicRowPieces();
    expect([...new Set(everythingWritten().flatMap(arabicPieces))].filter((p) => !pieces.has(p))).toEqual([]);
  });

  it('Arabic: «و» is the only letter a string writes against what goes in it, so the list joins that one', async () => {
    await i18n.changeLanguage('ar');
    for (const template of joiningTemplates()) {
      const joined = [...template.matchAll(/(\p{L}+)(?=\{\{)|\}\}(\p{L}+)/gu)].map((m) => m[1] ?? m[2]);
      expect({ template, joined: [...new Set(joined)] }).toEqual({ template, joined: ['و'] });
    }
  });

  it('English: every character is measured (one that isn’t counts as an “M”)', () => {
    // Marks of direction draw nothing. An Arabic letter in English is in a string the rows don't write (an ayah's words): below.
    const unmeasured = [...englishRowCharacters()].filter((c) => !/[\u2066-\u2069]|\p{Script=Arabic}/u.test(c));
    for (const style of Object.keys(ENGLISH)) expect({ style, unmeasured: unmeasured.filter((c) => ENGLISH[style][c] === undefined) }).toEqual({ style, unmeasured: [] });
    const written = new Set(everythingWritten().flatMap((s) => [...s]));
    const listed = englishRowCharacters();
    expect([...written].filter((c) => !listed.has(c))).toEqual([]);
    expect([...written].filter((c) => /\p{Script=Arabic}/u.test(c))).toEqual([]);
  });

  it('the app uses none of it: it measures on the phone, so a word no test has measured can’t put it on a wrong phrase', () => {
    const users: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) {
          if (e.name !== '__tests__' && e.name !== '__perf__') walk(p);
        } else if (/\.tsx?$/.test(e.name) && /(?:from|require\()\s*['"][^'"]*(?:\/jest\/|sfArabic|sfAdvances)/.test(readFileSync(p, 'utf8'))) users.push(relative(ROOT, p));
      }
    };
    walk(join(ROOT, 'src'));
    expect(users).toEqual([]);
    // The line's only widths are the ones the phone lays out (FittingLine.test fires them).
    const line = readFileSync(join(ROOT, 'src/components/activity/FittingLine.tsx'), 'utf8');
    expect(line).toMatch(/fittingLine\(lines, room, \(line\) => widths\[line\]\)/);
    expect(line).toMatch(/onLayout=\{\(e\) => measured\(line, e\.nativeEvent\.layout\.width\)\}/);
  });
});
