// The made-up account behind Revo's recordings names the Qur'an in the app's words of today. They were Nov 7's until Nov 29
// 2026 ("Al-Mutaffifin 35 to Al-Inshiqaq", where the app sends "Al-Inshiqaq"): the replies recorded and sampled from it were
// to words no app sends, and broke NAME-1 in ways no user would see.
import { contextWords } from '../words';

const account = require('../../../../functions/scripts/recording-account.json') as {
  todayPages: number[];
  context: { today: { plannedPages: number; nextPages: number[]; weakNext: number[] }; weakPages: number[]; passages: object; pageNames: object };
};
const { context, todayPages } = account;

it('[NAME-1] the recordings’ account sends the app’s own words for its pages', () => {
  const words = contextWords({ today: todayPages, next: context.today.nextPages, weakNext: context.today.weakNext, weak: context.weakPages });
  expect({ passages: context.passages, pageNames: context.pageNames }).toEqual({ passages: words.passages, pageNames: words.pageNames });
});

it('its pages agree with each other: today’s count, the next ones among today’s, the weak next among the next', () => {
  expect(todayPages).toHaveLength(context.today.plannedPages);
  expect(context.today.nextPages.every((p) => todayPages.includes(p))).toBe(true);
  expect(context.today.weakNext.every((p) => context.today.nextPages.includes(p) && context.weakPages.includes(p))).toBe(true);
});
