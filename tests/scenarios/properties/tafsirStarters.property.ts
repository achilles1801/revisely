// The server knows the app's own tafsir questions word for word (functions/src/revo/tafsir/select.ts), in both languages:
// they ask about all of what is on screen, so their words never choose the ayat (BEHAVIOUR.md REVO-44).
import { revo as ar } from '../../../src/i18n/ar/revo';
import { revo as en } from '../../../src/i18n/en/revo';
import { isOwnQuestion, searchWords } from '../../../functions/src/revo/tafsir/select';

describe.each([
  ['English', en.tafsir],
  ['Arabic', ar.tafsir],
] as const)('Revo’s own tafsir questions in %s', (_name, t) => {
  const own = [
    ...(['startPage1', 'startPage2', 'startPage3', 'startAyah1', 'startAyah2', 'startAyah3', 'nextChip'] as const).map((k) => t![k]!),
    // Another book's view, named as a sentence names it and as a title does.
    ...[...Object.values(t!.bookIn!), ...Object.values(t!.book!)].map((book) => t!.offerAsk!.replace('{{book}}', book!)),
  ];

  it.each(own)('[REVO-44] “%s” searches for nothing', (q) => {
    expect(isOwnQuestion(q)).toBe(true);
    expect(searchWords(q)).toEqual([]);
  });
});
