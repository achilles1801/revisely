import { i18n } from '../../../i18n';
import { partLine, partOf, partTitle, wholeLines } from '../partWords';
import { whole } from '../parts';

afterEach(async () => {
  await i18n.changeLanguage('en');
});

it('[ACT-58] the number first, "about" only where it is a division', () => {
  expect(partTitle({ cut: 'juz', n: 25 })).toBe('Juz 25');
  expect(partTitle({ cut: 'surah', n: 18 })).toBe('Al\u2011Kahf');
  expect(partLine({ minutes: 44, about: false }, 'revise')).toBe('45 minutes to revise');
  expect(partLine({ minutes: 10, about: true }, 'read')).toBe('About 10 minutes to read');
  expect(partLine({ minutes: 130, about: true }, 'memorize')).toBe('About 2 hours 10 minutes to memorize');
  expect(partOf({ pages: 20, days: 3 })).toBe('20 pages, timed on 3 days');
  expect(partOf({ pages: 0.3, days: 1 })).toBe('1 page, timed on 1 day');
});

it('[ACT-59] at rest: what everything they set takes, and nothing of fast or slow', () => {
  expect(wholeLines(whole(2, 20, 451, 23)!, 20)).toEqual(['Your 20 pages a day take about 40 minutes.', 'All 451 pages: about 15 hours, over 23 days.']);
  expect(wholeLines(whole(2, 1, 1, 1)!, 1)).toEqual(['Your page a day takes about 2 minutes.']);
});

it('in Arabic, with its own forms and digits', async () => {
  await i18n.changeLanguage('ar');
  expect(partLine({ minutes: 10, about: true }, 'revise')).toMatch(/^نحو .*للمراجعة$/);
  expect(partOf({ pages: 2, days: 2 })).toBe('صفحتان، وقتها من يومين');
});
