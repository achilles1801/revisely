// What the sun's page says, in words (lib/sunView says what, in facts; the strings: src/i18n/en/sun.ts).

import { formatNumeral, formatPercentage, t } from '../i18n';
import { shiftDay } from './dayKeys';
import { dayAndMonth } from './insightsRange';
import { NBSP, spokenText, surahName } from './passages';
import type { MiddleUnit, SunSays, SunSurah } from './sunView';

/** This many late surahs are named; the rest are "and 2 more". */
export const MOST_NAMED = 4;
/** "Revise these first tomorrow" for this many days' worth of late pages at most: more would be tomorrow's whole plan and then some. */
export const MOST_FIRST_DAYS = 2;

export interface SunWords {
  title: string;
  /** One or two sentences under it, each its own line. */
  lines: string[];
  /** The one action: late pages first tomorrow, or today's pages. */
  action: { kind: 'first'; label: string; pages: number[] } | { kind: 'today'; label: string } | null;
}

/** Held together: a name and its days are never on two lines. */
const held = (text: string) => text.split(' ').join(NBSP);

type On = { on: (o: { date: string }) => string; tomorrow: () => string; today: () => string };
/** A day as a sentence: today, tomorrow, or by its date. */
function onDay(day: string, today: string, say: On): string {
  if (day <= today) return say.today();
  if (day === shiftDay(today, 1)) return say.tomorrow();
  return say.on({ date: held(dayAndMonth(day)) });
}

const comes = (next: string | null, today: string): string =>
  next == null
    ? t('sun.notInPlan')
    : onDay(next, today, { on: (o) => t('sun.comesOn', o), tomorrow: () => t('sun.comesTomorrow'), today: () => t('sun.comesToday') });

const rest = (by: string, today: string): string =>
  onDay(by, today, { on: (o) => t('sun.restBy', o), tomorrow: () => t('sun.restByTomorrow'), today: () => t('sun.restToday') });

/** "2 pages aren't in your plan. The rest come round by 20 December."; null when the plan holds all of them. */
function outsidePlan(outside: number, by: string | null, today: string): string | null {
  if (by == null) return t('sun.noneInPlan');
  return outside > 0 ? `${t('sun.outside', { count: outside })} ${rest(by, today)}` : null;
}

export function sunWords(
  says: SunSays,
  {
    today,
    perDay,
    firstRoundUntil,
    todayLeft,
  }: {
    today: string;
    /** The pages the plan gives a day, about. */
    perDay: number;
    /** The last day of the account's first time round; null when it isn't known. */
    firstRoundUntil: string | null;
    /** Today has pages still to revise. */
    todayLeft: boolean;
  },
): SunWords {
  switch (says.kind) {
    case 'empty':
      return { title: t('sun.empty'), lines: [t('sun.emptyLine')], action: null };
    case 'away': {
      const title =
        says.days == null
          ? t('sun.neverRevised')
          : says.days === 0
            ? t('sun.pagesLate', { late: says.late.length, count: says.of })
            : t('sun.daysSince', { count: says.days });
      const line =
        outsidePlan(says.outside, says.by, today) ??
        onDay(says.by!, today, {
          on: (o) => t('sun.everythingBy', o),
          tomorrow: () => t('sun.everythingByTomorrow'),
          today: () => t('sun.everythingToday'),
        });
      return { title, lines: [line], action: todayLeft ? { kind: 'today', label: t('sun.startToday') } : null };
    }
    case 'late': {
      const n = says.surahs.length;
      const one = n === 1 ? says.surahs[0] : null;
      const title = one ? t('sun.surahLate', { surah: surahName(one.surah) }) : t('sun.surahsLate', { count: n });
      const by =
        outsidePlan(says.outside, says.by, today) ??
        (one
          ? onDay(says.by!, today, { on: (o) => t('sun.oneBy', o), tomorrow: () => t('sun.oneByTomorrow'), today: () => t('sun.comesToday') })
          : onDay(says.by!, today, { on: (o) => t('sun.allBy', o), tomorrow: () => t('sun.allByTomorrow'), today: () => t('sun.allToday') }));
      const first = one != null || says.late.length <= MOST_FIRST_DAYS * Math.max(1, perDay);
      return {
        title,
        lines: [one ? revised(one) : lateList(says.surahs), one && says.by == null ? t('sun.notInPlan') : by],
        action: first ? { kind: 'first', label: t('sun.reviseFirst', { count: n }), pages: says.late } : null,
      };
    }
    case 'first': {
      const line =
        says.ends == null
          ? t('sun.noneInPlan')
          : firstRoundUntil != null && today <= firstRoundUntil
            ? onDay(says.ends, today, { on: (o) => t('sun.firstEnds', o), tomorrow: () => t('sun.firstEndsTomorrow'), today: () => t('sun.firstEndsToday') })
            : rest(says.ends, today);
      return { title: t('sun.soFar', { done: says.done, count: says.of }), lines: [line], action: null };
    }
    case 'onTime': {
      const { surah, days, next } = says.longest;
      if (days === 0) return { title: t('sun.onTime'), lines: [t('sun.allRevisedToday')], action: null };
      const name = surahName(surah);
      const line = days == null ? t('sun.partNever', { surah: name }) : t('sun.longest', { count: days, surah: name, days: held(t('sun.days', { count: days })) });
      return { title: t('sun.onTime'), lines: [line, comes(next, today)], action: null };
    }
  }
}

/** This long at most, a name and its days are one piece; longer, a small phone at large text has no line for it. */
const ONE_PIECE = 20;

/** "Yusuf 37 days"; "Al-Munafiqun not revised yet" (never one piece, and its name always is). */
function surahDays({ surah, days }: SunSurah): string {
  const name = surahName(surah);
  if (days == null) return t('sun.surahNever', { surah: name });
  const whole = t('sun.surahDays', { surah: name, count: days });
  if (whole.length <= ONE_PIECE || !whole.startsWith(`${name} `)) return held(whole);
  return `${name} ${held(whole.slice(name.length + 1))}`;
}

/** "Yusuf 37 days, Al-Anbiya 32 days and 2 more." */
function lateList(surahs: readonly SunSurah[]): string {
  const each = surahs.slice(0, MOST_NAMED).map(surahDays).join(t('sun.listSeparator'));
  const more = surahs.length - MOST_NAMED;
  return more > 0 ? t('sun.andMore', { list: each, count: more }) : t('sun.listEnd', { list: each });
}

/** "Revised 37 days ago.", "Revised today.", "Not revised yet." */
function revised({ days }: Pick<SunSurah, 'days'>): string {
  if (days == null) return t('sun.notRevised');
  return days === 0 ? t('sun.revisedToday') : days === 1 ? t('sun.revisedYesterday') : t('sun.revisedAgo', { count: days });
}

/** A surah under a finger; `info` is null when none of it is memorized. */
export function surahWords(surah: number, info: SunSurah | null, today: string): Pick<SunWords, 'title' | 'lines'> {
  return { title: surahName(surah), lines: info ? [revised(info), comes(info.next, today)] : [t('sun.notMemorized')] };
}

// ── The middle ───────────────────────────────────────────────────────────

export interface SunRounds {
  /** "3.5", "28%". */
  text: string;
  /** Under the number, the longest phrase first. */
  units: MiddleUnit[];
  /** Under one time round. */
  first: boolean;
  /** The share of the round in hand. */
  share: number;
}

/** Which plural the number takes: the whole of it ("3.5" as 3), but more than 1 is never "time round". */
const plural = (n: number, text: string) => (text === '1' ? 1 : Math.max(2, Math.floor(n)));

/** The times round everything memorized: "3.5" "times round", "28%" "of the first round" before the first is done. */
export function sunRounds(n: number): SunRounds {
  if (n < 0.995) {
    return {
      text: formatPercentage(Math.round(n * 100)),
      // Widths over the type size, rounded up (sunWords.test measures them).
      units: [
        { text: t('sun.ofFirst'), em: 7.9 },
        { text: t('sun.ofFirstShort'), em: 4.7 },
      ],
      first: true,
      share: n,
    };
  }
  const western = n < 10 ? n.toFixed(1).replace(/\.0$/, '') : String(Math.floor(n));
  const count = plural(n, western);
  return {
    text: formatNumeral(western),
    units: [
      { text: t('sun.timesRound', { count }), em: 5.6 },
      { text: t('sun.rounds', { count }), em: 3.3 },
    ],
    first: false,
    share: n - Math.floor(n + 1e-6),
  };
}

/** The middle under a finger: "3.5 times round", "All you've memorized, since 31 August." */
export function roundsWords(n: number, since: string | null): Pick<SunWords, 'title' | 'lines'> {
  return { title: roundsTitle(n), lines: since ? [t('sun.roundsSince', { date: held(dayAndMonth(since)) })] : [] };
}

function roundsTitle(n: number): string {
  const { text, first } = sunRounds(n);
  if (first) return t('sun.firstTitle', { share: text });
  return t('sun.roundsTitle', { count: plural(n, text), rounds: text });
}

// ── VoiceOver ────────────────────────────────────────────────────────────

/** "Your Qur'an, 3.5 times round". */
export const sunLabel = (n: number | null): string => (n == null ? t('sun.label') : t('sun.labelRounds', { rounds: roundsTitle(n) }));

/** "Yusuf, 37 days, late", "Al-Kahf, revised 10 days ago". */
export function surahValue({ surah, days }: SunSurah, late: boolean): string {
  const name = spokenText(surahName(surah));
  if (late) return days == null ? t('sun.valueNeverLate', { surah: name }) : t('sun.valueLate', { surah: name, days: t('sun.days', { count: days }) });
  return t('sun.value', { surah: name, what: revised({ days }) });
}
