// What Coverage's page says, in words (lib/shelf/books says what, in facts; the strings: src/i18n/en/shelf.ts).

import { dayMonth, formatNumber, t } from '../../i18n';
import { shiftDay } from '../dayKeys';
import { dayAndMonth } from '../insightsRange';
import { rowName, type PageRecency } from '../lastRevised';
import { NBSP, spokenText } from '../passages';
import type { PastDay } from './past';
import { shelfSays, type Book, type Part, type Shelf, type ShelfSays } from './books';

export interface ShelfWords {
  title: string;
  lines: string[];
}

/** Held together: a name and its days are never on two lines. */
const held = (text: string) => text.split(' ').join(NBSP);

const days = (count: number) => t('shelf.days', { count });

export const partName = ({ of, number }: Pick<Part, 'of' | 'number'>): string => rowName({ view: of, number });

/** A day as a sentence: today, tomorrow, or by its weekday and date. */
function onDay(day: string, today: string, say: { on: (o: { date: string }) => string; tomorrow: () => string; today: () => string }): string {
  if (day <= today) return say.today();
  if (day === shiftDay(today, 1)) return say.tomorrow();
  const [y, m, d] = day.split('-').map(Number);
  return say.on({ date: held(dayMonth(new Date(y, m - 1, d), { weekday: 'long' })) });
}

/** Along a book's spine: "40 days", "today", "not yet", "never". */
export function spine({ state, wait }: Pick<PageRecency, 'state' | 'wait'>): string {
  if (state === 'notYet') return t('shelf.notYet');
  if (state === 'never') return t('shelf.never');
  return wait === 0 ? t('shelf.today') : days(wait);
}

/** The longest of the words on the books, in letters: what each book has room for. */
export const spineLetters = (books: readonly Pick<Book, 'oldest'>[]): number => Math.max(5, ...books.map((b) => spine(b.oldest).length));

type Of = 'shelf.ofJuz' | 'shelf.ofSurah';
const ofOf = (p: Pick<Part, 'of'>): Of => (p.of === 'juz' ? 'shelf.ofJuz' : 'shelf.ofSurah');

function wasRevised(p: Part): string {
  const of = ofOf(p);
  const name = held(partName(p));
  if (p.oldest.state === 'dated') {
    const { wait } = p.oldest;
    return wait === 0 ? t(`${of}.today`, { name }) : wait === 1 ? t(`${of}.yesterday`, { name }) : t(`${of}.ago`, { count: wait, name, days: held(days(wait)) });
  }
  const part = p.fresh < p.pages;
  if (p.oldest.state === 'never') return t(part ? `${of}.partNever` : `${of}.never`, { name });
  return t(part ? `${of}.partNotYet` : `${of}.notYet`, { name });
}

const comes = (p: Part, today: string): string => {
  const of = ofOf(p);
  if (p.next == null) return t(`${of}.notInPlan`);
  return onDay(p.next, today, { on: (o) => t(`${of}.comesOn`, o), tomorrow: () => t(`${of}.comesTomorrow`), today: () => t(`${of}.comesToday`) });
};

/** "Late.", or how many of its pages are. */
const lateOf = (p: Part): string =>
  p.late === 0 ? '' : p.late === p.pages ? t(`${ofOf(p)}.late`) : t(`${ofOf(p)}.lateSome`, { count: p.late, of: formatNumber(p.pages) });

/** What is picked: "Juz 18 was revised 40 days ago", "Late. It comes round on Friday 4 December." */
export function pickedWords(p: Part, { today, plan }: { today: string; plan: boolean }): ShelfWords {
  const when = plan ? [lateOf(p), comes(p, today)].filter((x) => x !== '').join(' ') : '';
  const have = p.pages < p.total ? t(`${ofOf(p)}.have`, { count: p.total, have: formatNumber(p.pages) }) : '';
  return { title: wasRevised(p), lines: [when, have].filter((x) => x !== '') };
}

/** VoiceOver's, of a book or a surah: "Juz 18, revised 40 days ago, late"; as of an earlier day, "Juz 18 had waited 14 days". */
export function partLabel(p: Part, then = false): string {
  if (then) return spokenText(pastPart(p));
  const of = ofOf(p);
  const name = spokenText(partName(p));
  const { state, wait } = p.oldest;
  const what =
    state === 'notYet'
      ? t(`${of}.saidNotYet`, { name })
      : state === 'never'
        ? t(`${of}.saidNever`, { name })
        : wait === 0
          ? t(`${of}.saidToday`, { name })
          : wait === 1
            ? t(`${of}.saidYesterday`, { name })
            : t(`${of}.saidAgo`, { name, count: wait });
  return p.late > 0 ? t(`${of}.saidLate`, { what }) : what;
}

/** How they all stand: "3 juz are late", "Juz 18 has waited longest, 40 days." */
export function shelfWords(says: ShelfSays, { today, plan, firstRoundUntil }: { today: string; plan: boolean; firstRoundUntil: string | null }): ShelfWords {
  switch (says.kind) {
    case 'empty':
      return { title: t('shelf.empty'), lines: [t('shelf.emptyLine')] };
    case 'late': {
      const [first] = says.books;
      if (says.books.length === 1) {
        const waited = first.oldest.state === 'dated' ? t('shelf.oneWaited', { count: first.oldest.wait }) : `${wasRevised(first)}.`;
        return { title: t('shelf.oneLate', { name: held(partName(first)) }), lines: [waited, comes(first, today)] };
      }
      return { title: t('shelf.manyLate', { count: says.books.length }), lines: [longest(first)] };
    }
    case 'first': {
      const { done, of, until } = says;
      const title = t('shelf.soFar', { count: of, done: formatNumber(done) });
      if (!plan || until == null) return { title, lines: [t('shelf.noneInPlan')] };
      const first = firstRoundUntil != null && today <= firstRoundUntil;
      const line = first
        ? onDay(until, today, { on: (o) => t('shelf.firstEnds', o), tomorrow: () => t('shelf.firstEndsTomorrow'), today: () => t('shelf.firstEndsToday') })
        : onDay(until, today, { on: (o) => t('shelf.restBy', o), tomorrow: () => t('shelf.restByTomorrow'), today: () => t('shelf.restToday') });
      return { title, lines: [line] };
    }
    case 'one':
      return pickedWords(says.book, { today, plan });
    case 'onTime': {
      const title = says.plan ? t('shelf.nothingLate') : t('shelf.noPlan');
      const { oldest } = says.longest;
      return { title, lines: [oldest.state === 'dated' && oldest.wait === 0 ? t('shelf.allToday') : longest(says.longest)] };
    }
  }
}

const longest = (b: Book): string =>
  b.oldest.state === 'dated' ? t('shelf.longest', { name: held(partName(b)), days: held(days(b.oldest.wait)) }) : `${wasRevised(b)}.`;

// ── As of an earlier day (ACT-62) ────────────────────────────────────────

/** A part as it stood: "Juz 28 had waited 14 days". */
function pastPart(p: Part): string {
  const of = ofOf(p);
  const name = held(partName(p));
  if (p.oldest.state === 'dated') return p.oldest.wait === 0 ? t(`${of}.thatDay`, { name }) : t(`${of}.waited`, { name, days: held(days(p.oldest.wait)) });
  return t(p.fresh < p.pages ? `${of}.wasPartNotYet` : `${of}.wasNotYet`, { name });
}

export const pastPicked = (p: Part): ShelfWords => ({ title: pastPart(p), lines: [] });

/** The page's words as of an earlier day: the longest wait, and nothing of late. */
export function pastWords(shelf: Shelf): ShelfWords {
  const says = shelfSays(shelf);
  switch (says.kind) {
    case 'empty':
      return { title: t('shelf.past.nothing'), lines: [] };
    case 'one':
      return pastPicked(says.book);
    case 'onTime':
      if (says.longest.oldest.state !== 'dated') return pastPicked(says.longest);
      return {
        title: says.longest.oldest.wait === 0 ? t('shelf.past.allThatDay') : t('shelf.past.longest', { name: held(partName(says.longest)), days: held(days(says.longest.oldest.wait)) }),
        lines: [],
      };
    default:
      return { title: t('shelf.soFar', { count: shelf.pages, done: formatNumber(shelf.pages - shelf.fresh) }), lines: [] };
  }
}

/** The day looked at, as the page says it ("As of 1 November") and as its menu lists it ("1 November"). */
export function asOfWords(day: PastDay | null): string {
  if (day == null) return t('shelf.past.today');
  return day.kind === 'week' ? t('shelf.past.weekAgo') : t('shelf.past.date', { date: dayAndMonth(day.day) });
}
export const pastDayName = (day: PastDay | null): string =>
  day == null ? t('shelf.past.pickToday') : day.kind === 'week' ? t('shelf.past.pickWeekAgo') : dayAndMonth(day.day);

/** The whole page's words at rest. */
export const restWords = (shelf: Shelf, o: { today: string; firstRoundUntil: string | null }): ShelfWords => shelfWords(shelfSays(shelf), { ...o, plan: shelf.plan });
