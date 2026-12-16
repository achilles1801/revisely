// In Arabic no dot stands beside a number (BEHAVIOUR.md LANG-4): an Arabic-Indic zero is a dot (٠), so "· ٤" reads as ٤٠. A new one in
// src/i18n/ar, or a new " · " written in code rather than asked of between(), fails here.
import { readFileSync } from 'fs';
import { join } from 'path';
import ts from 'typescript';
import { appSourceFiles } from '../../../jest/rawStrings';
import { ar } from '../ar';
import { between, formatNumber, i18n, t } from '..';

const SRC = join(__dirname, '../..');
afterEach(() => i18n.changeLanguage('en'));

describe('[LANG-4] what stands between two things', () => {
  it('in English it is the dot, as it was, however the line may break at it', () => {
    expect([between(), between('held'), between('heldBefore'), between('wide')]).toEqual([' · ', ' · ', ' · ', '  ·  ']);
  });
  it('in Arabic a comma, never parted from the word before it', async () => {
    await i18n.changeLanguage('ar');
    expect([between(), between('held'), between('heldBefore'), between('wide')]).toEqual(['، ', '، ', '، ', '، ']);
    expect(['صفحتان', formatNumber(4)].join(between())).toBe('صفحتان، ٤');
  });
});

describe('[LANG-4] the Arabic strings', () => {
  const leaves = (o: object, prefix = ''): [string, string][] =>
    Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? leaves(v, `${prefix}${k}.`) : [[`${prefix}${k}`, String(v)] as [string, string]]));
  /** A dot with a value or a number at either side of it (a value may be one), or at an end (what it is joined to may be one). */
  const besideANumber = (text: string): boolean =>
    text
      .replace(/[⁦-⁩]/g, '')
      .split('·')
      .some((part, i, all) => {
        const left = part.trimEnd();
        const right = (all[i + 1] ?? 'x').trimStart();
        return i < all.length - 1 && (/(^|[}\d٠-٩%٪])$/.test(left) || /^($|[{\d٠-٩])/.test(right));
      });
  /** Coverage's, Gaps' and Last revised's, until their page's new build (Nov 30 2026) writes them: it may take them off this list. */
  const THEIRS = new Set(['insights.gaps.pickedGap', 'insights.gaps.cue', 'insights.lastRevised.yesterday', ...['zero', 'one', 'two', 'few', 'many', 'other'].map((f) => `insights.lastRevised.ago_${f}`)]);

  it('the check finds one before a number, after one, beside a value, and at an end; between words it is only a dot', () => {
    for (const bad of ['بعد · ٤ أيام', 'الصفحة ١ · آخر', '{{day}} · صفحة', 'صفحة · {{time}}', '· أثناء', 'الاستماع · ⁨{{voice}}⁩']) expect([bad, besideANumber(bad)]).toEqual([bad, true]);
    for (const fine of ['اليوم · الأيام المتتالية: {{days}}', 'خاطئة · منسية', '{{count}} آيات · حتى', 'بعد، ٤ أيام']) expect([fine, besideANumber(fine)]).toEqual([fine, false]);
  });
  it('has none beside a number: a comma ("، ") in its place', () => {
    expect(leaves(ar).filter(([key, text]) => !THEIRS.has(key) && besideANumber(text)).map(([key, text]) => `${key}: ${text}`)).toEqual([]);
  });
});

describe('[LANG-4] joins in code', () => {
  /** Where a dot is written out, and how many times: not UI that Arabic draws, or theirs (above). */
  const ALLOWED: Record<string, number> = {
    'i18n/between.ts': 4,
    'components/activity/InsightsView.tsx': 1,
    'lib/insightsGaps.ts': 1,
    'lib/insightsPages.ts': 1,
    'lib/juzSheet.ts': 1,
    'screens/activity/LastRevisedScreen.tsx': 1,
    // Revo's stand-in for tests and previews.
    'lib/revo/memoryBackend.ts': 2,
    // A credit's version: "v1.2", in Latin digits.
    'lib/translation.ts': 1,
    // The preview's "· 0/1", in Latin digits.
    'screens/preview/SmartTrackingPreviewScreen.tsx': 1,
  };
  /** What's new's pictures are of the app in English; E2E builds' own boards and status line. */
  const FOLDERS = /^(i18n\/(en|ar)|components\/whatsNew|lib\/e2e)\//;

  function written(file: string): number {
    const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    let n = 0;
    const visit = (node: ts.Node) => {
      const text = ts.isStringLiteralLike(node) || ts.isJsxText(node) || node.kind === ts.SyntaxKind.TemplateHead || node.kind === ts.SyntaxKind.TemplateMiddle || node.kind === ts.SyntaxKind.TemplateTail ? node.getText(source) : '';
      n += text.split('·').length - 1;
      ts.forEachChild(node, visit);
    };
    visit(source);
    return n;
  }

  it('ask between(): no new dot is written in a file (a list: parts.join(between()))', () => {
    const over = appSourceFiles(SRC)
      .filter((name) => !FOLDERS.test(name))
      .map((name) => [name, written(join(SRC, name))] as const)
      .filter(([name, n]) => n > (ALLOWED[name] ?? 0));
    expect(over).toEqual([]);
  });
  it('the check reads strings, templates and JSX, not comments', () => {
    expect(written(join(SRC, 'i18n/between.ts'))).toBe(4);
    expect(written(join(SRC, 'lib/translation.ts'))).toBe(1);
  });
});

it('[LANG-4] a string with its values in: a place, a time, a day', async () => {
  await i18n.changeLanguage('ar');
  expect(t('activity.oneTab.workedTime', { time: `${formatNumber(8)} د` })).toBe('عملت عليه، ٨ د');
  expect(t('read.reader.subtitleShort', { page: 50, juz: 3 })).toBe('الصفحة ٥٠، الجزء ٣');
});
